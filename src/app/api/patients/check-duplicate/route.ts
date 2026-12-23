import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken } from '@/lib/auth';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

interface DuplicateCheckRequest {
    first_name: string;
    last_name: string;
    phone?: string;
    age?: number;
    city?: string;
}

// Helper to calculate name similarity using Levenshtein distance
function nameSimilarity(name1: string, name2: string): number {
    const s1 = name1.toLowerCase().trim();
    const s2 = name2.toLowerCase().trim();
    
    if (s1 === s2) return 100;
    if (s1.length === 0 || s2.length === 0) return 0;
    
    // Calculate Levenshtein distance
    const matrix: number[][] = [];
    
    for (let i = 0; i <= s1.length; i++) {
        matrix[i] = [i];
    }
    for (let j = 0; j <= s2.length; j++) {
        matrix[0][j] = j;
    }
    
    for (let i = 1; i <= s1.length; i++) {
        for (let j = 1; j <= s2.length; j++) {
            if (s1[i - 1] === s2[j - 1]) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1, // substitution
                    matrix[i][j - 1] + 1,     // insertion
                    matrix[i - 1][j] + 1      // deletion
                );
            }
        }
    }
    
    const distance = matrix[s1.length][s2.length];
    const maxLength = Math.max(s1.length, s2.length);
    
    return Math.round((1 - distance / maxLength) * 100);
}

// POST - Check for potential duplicate patients
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body: DuplicateCheckRequest = await request.json();
        const { first_name, last_name, phone, age, city } = body;

        if (!first_name || !last_name) {
            return NextResponse.json({ duplicates: [], matchType: null });
        }

        const duplicates: any[] = [];
        let matchType: string | null = null;

        // Strategy 1: EXACT PHONE MATCH (Strongest identifier)
        // Phone is unique per person - if phone matches, highly likely same person
        if (phone && phone.length === 10) {
            const phoneMatches = db.prepare(`
                SELECT id, first_name, middle_name, last_name, age, gender, phone, city,
                    (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
                    created_at
                FROM patients
                WHERE phone = ? AND is_deleted = 0
                LIMIT 5
            `).all(phone) as any[];

            if (phoneMatches.length > 0) {
                matchType = 'phone_exact';
                duplicates.push(...phoneMatches.map(p => ({
                    ...p,
                    match_reason: 'Same phone number',
                    match_confidence: 'HIGH',
                    years_since_registered: Math.floor((Date.now() - new Date(p.created_at).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
                })));
            }
        }

        // Strategy 2: NAME + PHONE PARTIAL (for cases where phone partially entered)
        if (duplicates.length === 0 && phone && phone.length >= 5) {
            const partialPhoneMatches = db.prepare(`
                SELECT id, first_name, middle_name, last_name, age, gender, phone, city,
                    (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
                    created_at
                FROM patients
                WHERE LOWER(first_name) = LOWER(?) 
                  AND LOWER(last_name) = LOWER(?)
                  AND phone LIKE ?
                  AND is_deleted = 0
                LIMIT 5
            `).all(first_name.trim(), last_name.trim(), `%${phone}%`) as any[];

            if (partialPhoneMatches.length > 0) {
                matchType = 'name_phone_partial';
                duplicates.push(...partialPhoneMatches.map(p => ({
                    ...p,
                    match_reason: 'Same name, similar phone',
                    match_confidence: 'HIGH',
                    years_since_registered: Math.floor((Date.now() - new Date(p.created_at).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
                })));
            }
        }

        // Strategy 3: NAME ONLY MATCH (for returning patients after years)
        // If exact name match exists, show them regardless of age
        if (duplicates.length === 0) {
            const nameOnlyMatches = db.prepare(`
                SELECT id, first_name, middle_name, last_name, age, gender, phone, city,
                    (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
                    created_at
                FROM patients
                WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?)
                  AND is_deleted = 0
                ORDER BY updated_at DESC
                LIMIT 5
            `).all(first_name.trim(), last_name.trim()) as any[];

            if (nameOnlyMatches.length > 0) {
                // Calculate expected age based on registration
                const matchesWithAgeCheck = nameOnlyMatches.map(p => {
                    const yearsSinceRegistered = Math.floor(
                        (Date.now() - new Date(p.created_at).getTime()) / (365.25 * 24 * 60 * 60 * 1000)
                    );
                    const expectedCurrentAge = p.age ? p.age + yearsSinceRegistered : null;
                    
                    // Check if provided age matches expected age (±2 years tolerance)
                    let ageMatches = false;
                    let confidence = 'MEDIUM';
                    
                    if (age && expectedCurrentAge) {
                        const ageDiff = Math.abs(age - expectedCurrentAge);
                        if (ageDiff <= 2) {
                            ageMatches = true;
                            confidence = 'HIGH';
                        } else if (ageDiff <= 5) {
                            ageMatches = true;
                            confidence = 'MEDIUM';
                        }
                    }

                    // City match boosts confidence
                    if (city && p.city && city.toLowerCase() === p.city.toLowerCase()) {
                        confidence = confidence === 'HIGH' ? 'HIGH' : 'MEDIUM';
                    }

                    return {
                        ...p,
                        years_since_registered: yearsSinceRegistered,
                        expected_current_age: expectedCurrentAge,
                        age_matches: ageMatches,
                        match_reason: ageMatches 
                            ? `Same name, age matches (registered ${yearsSinceRegistered}y ago at age ${p.age})`
                            : `Same name (registered ${yearsSinceRegistered}y ago)`,
                        match_confidence: confidence
                    };
                });

                // Prioritize matches where age also matches
                const sortedMatches = matchesWithAgeCheck.sort((a, b) => {
                    if (a.age_matches && !b.age_matches) return -1;
                    if (!a.age_matches && b.age_matches) return 1;
                    return 0;
                });

                matchType = 'name_match';
                duplicates.push(...sortedMatches);
            }
        }

        // Strategy 4: FUZZY NAME MATCH (handles typos, nicknames)
        // Only trigger if we have additional identifying info (phone or age)
        if (duplicates.length === 0 && (phone || age)) {
            // Search with looser criteria - but require BOTH first and last name prefix match
            const fuzzyQuery = `
                SELECT id, first_name, middle_name, last_name, age, gender, phone, city,
                    (first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name) as name,
                    created_at
                FROM patients
                WHERE (
                    (LOWER(first_name) LIKE LOWER(?) AND LOWER(last_name) LIKE LOWER(?))
                    ${phone ? 'OR phone = ?' : ''}
                )
                AND is_deleted = 0
                LIMIT 10
            `;
            const fuzzyParams = [
                `${first_name.trim().substring(0, 3)}%`,
                `${last_name.trim().substring(0, 3)}%`,
                ...(phone ? [phone] : [])
            ];

            const fuzzyMatches = db.prepare(fuzzyQuery).all(...fuzzyParams) as any[];

            // Filter and score fuzzy matches - require BOTH names to be similar
            const scoredMatches = fuzzyMatches
                .map(p => {
                    const firstNameSim = nameSimilarity(first_name, p.first_name);
                    const lastNameSim = nameSimilarity(last_name, p.last_name);
                    
                    // Use minimum of both similarities to ensure BOTH names match
                    // This prevents "John Jain" matching "Mike Jain" just because last names are same
                    const combinedSim = Math.min(firstNameSim, lastNameSim);
                    
                    const yearsSinceRegistered = Math.floor(
                        (Date.now() - new Date(p.created_at).getTime()) / (365.25 * 24 * 60 * 60 * 1000)
                    );

                    return {
                        ...p,
                        name_similarity: combinedSim,
                        first_name_similarity: firstNameSim,
                        last_name_similarity: lastNameSim,
                        years_since_registered: yearsSinceRegistered,
                        match_reason: `Similar name (${Math.round(firstNameSim)}% first, ${Math.round(lastNameSim)}% last)`,
                        match_confidence: combinedSim >= 85 ? 'MEDIUM' : 'LOW'
                    };
                })
                .filter(p => p.name_similarity >= 70) // Both names must be at least 70% similar
                .sort((a, b) => b.name_similarity - a.name_similarity)
                .slice(0, 5);

            if (scoredMatches.length > 0) {
                matchType = 'fuzzy_name';
                duplicates.push(...scoredMatches);
            }
        }

        return NextResponse.json({ 
            duplicates,
            matchType,
            searchCriteria: { first_name, last_name, phone: phone || null, age: age || null }
        });
    } catch (error) {
        console.error('Error checking duplicates:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
