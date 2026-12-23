module.exports = {
  apps: [
    {
      name: "clinic-app",
      cwd: "E:/clinic-app",
      script: "node_modules/next/dist/bin/next",
      args: "start --hostname 0.0.0.0 --port 3000",
      env: {
        NODE_ENV: "production",
        NEXT_PUBLIC_API_URL: "http://192.168.1.29:3000"
      },
      autorestart: true,
      watch: false,
      max_memory_restart: "500M"
    }
  ]
};