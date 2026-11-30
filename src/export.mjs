import { exportTheme } from './build.mjs';

try { console.log('Exported ' + exportTheme(...process.argv.slice(2))); }
catch (error) { console.error(error.message); process.exitCode = 1; }
