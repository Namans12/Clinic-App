import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { verifyToken, logAudit } from '@/lib/auth';

// Helper to get authenticated user
function getUser(request: NextRequest) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) return null;
    const session = verifyToken(token);
    return session?.user || null;
}

// POST - Merge two patient records
export async function POST(request: NextRequest) {
    const user = getUser(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'doctor') {
        return NextResponse.json({ error: 'Forbidden: Doctor access required' }, { status: 403 });
    }

    try {
        const body = await request.json();
        const { primaryPatientId, secondaryPatientId } = body;

        if (!primaryPatientId || !secondaryPatientId) {
            return NextResponse.json({ error: 'Both patient IDs are required' }, { status: 400 });
        }

        if (primaryPatientId === secondaryPatientId) {
            return NextResponse.json({ error: 'Cannot merge a patient with itself' }, { status: 400 });
        }

        // Get both patients
        const primaryPatient = db.prepare('SELECT * FROM patients WHERE id = ? AND is_deleted = 0').get(primaryPatientId) as any;
        const secondaryPatient = db.prepare('SELECT * FROM patients WHERE id = ? AND is_deleted = 0').get(secondaryPatientId) as any;

        if (!primaryPatient) {
            return NextResponse.json({ error: 'Primary patient not found' }, { status: 404 });
        }

        if (!secondaryPatient) {
            return NextResponse.json({ error: 'Secondary patient not found' }, { status: 404 });
        }

        // Begin transaction
        const transaction = db.transaction(() => {
            // Move all receipts from secondary to primary
            db.prepare('UPDATE receipts SET patient_id = ? WHERE patient_id = ?').run(primaryPatientId, secondaryPatientId);

            // Move all visits from secondary to primary
            db.prepare('UPDATE visits SET patient_id = ? WHERE patient_id = ?').run(primaryPatientId, secondaryPatientId);

            // Move all appointments from secondary to primary
            db.prepare('UPDATE appointments SET patient_id = ? WHERE patient_id = ?').run(primaryPatientId, secondaryPatientId);

            // Merge patient data - fill in missing fields from secondary
            const fieldsToMerge = [
                'date_of_birth', 'age', 'gender', 'phone', 'address_line1', 'address_line2',
                'city', 'state', 'pincode', 'blood_group', 'allergies', 'chronic_conditions',
                'emergency_contact_name', 'emergency_contact_relation', 'emergency_contact_phone'
            ];

            const updates: string[] = [];
            const updateParams: any[] = [];

            for (const field of fieldsToMerge) {
                if (!primaryPatient[field] && secondaryPatient[field]) {
                    updates.push(`${field} = ?`);
                    updateParams.push(secondaryPatient[field]);
                }
            }

            // Merge notes
            if (secondaryPatient.notes) {
                const mergedNotes = primaryPatient.notes 
                    ? `${primaryPatient.notes}\n\n--- Merged from Patient #${secondaryPatientId} ---\n${secondaryPatient.notes}`
                    : secondaryPatient.notes;
                updates.push('notes = ?');
                updateParams.push(mergedNotes);
            }

            if (updates.length > 0) {
                updates.push('updated_at = CURRENT_TIMESTAMP');
                updateParams.push(primaryPatientId);
                db.prepare(`UPDATE patients SET ${updates.join(', ')} WHERE id = ?`).run(...updateParams);
            }

            // Soft delete the secondary patient
            db.prepare(`
                UPDATE patients 
                SET is_deleted = 1, 
                    deleted_at = CURRENT_TIMESTAMP, 
                    deleted_by = ?,
                    notes = COALESCE(notes, '') || '\n\n--- MERGED INTO PATIENT #' || ? || ' ---'
                WHERE id = ?
            `).run(user.id, primaryPatientId, secondaryPatientId);

            return {
                receiptsTransferred: db.prepare('SELECT changes()').get(),
            };
        });

        const result = transaction();

        const primaryName = `${primaryPatient.first_name} ${primaryPatient.last_name}`;
        const secondaryName = `${secondaryPatient.first_name} ${secondaryPatient.last_name}`;
        
        logAudit(
            user.id, 
            'MERGE', 
            'patient', 
            primaryPatientId, 
            `Merged patient #${secondaryPatientId} (${secondaryName}) into #${primaryPatientId} (${primaryName})`
        );

        return NextResponse.json({
            success: true,
            message: `Successfully merged "${secondaryName}" into "${primaryName}"`,
            primaryPatientId,
            secondaryPatientId,
        });
    } catch (error) {
        console.error('Error merging patients:', error);
        return NextResponse.json({ error: 'Failed to merge patients' }, { status: 500 });
    }
}
