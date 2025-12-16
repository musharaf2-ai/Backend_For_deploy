import serverless from "serverless-http";
import createApp from "../app.js";

const app = createApp();

const handler = serverless(app);

export default handler;
