import dotenv from "dotenv";
import createApp from "./app.js";
import { connectDB } from "./lib/db.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

const app = createApp();

// Connect to DB and start local server
connectDB();

app.listen(PORT, () => {
  console.log("Server is running on http://localhost:" + PORT);
});
