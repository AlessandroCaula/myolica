// Myolica's version, shown in Settings. Myolica.app's server is compiled with MYOLICA_VERSION fixed to the app's own
// version (scripts/build-app.ts), so a test build (1.0.0-rc.2) says so; elsewhere it's package.json's.
import pkg from "../../package.json";

export const VERSION = process.env.MYOLICA_VERSION || pkg.version;
