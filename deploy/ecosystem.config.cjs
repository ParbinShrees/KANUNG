// pm2 keeps the KANUNG app running and starts it again after a crash or a reboot (DEPLOY.md, step 7).
// All settings and secrets come from kanung-backend/.env on the server, never from this file.
module.exports = {
  apps: [
    {
      name: "kanung",
      cwd: __dirname + "/../kanung-backend",
      script: "dist/server.js",
      // One process only: the order-expiry and 8 PM summary timers must not run twice.
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "600M",
      env: { NODE_ENV: "production" },
    },
  ],
};
