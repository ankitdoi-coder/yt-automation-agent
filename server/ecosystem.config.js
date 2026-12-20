module.exports = {
  apps: [
    {
      name: 'examiq-server',
      script: './server/index.js',
      cwd: '.',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '750M',
      node_args: '--max-old-space-size=512',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
    },
  ],
};
