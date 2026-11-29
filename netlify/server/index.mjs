
import serverModule from "../../server.js";

// Reuse your existing Node.js backend.
// Do not call listen(); Netlify manages the server.
const server = serverModule.createServer();

export default server;
