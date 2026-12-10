import express from "express";
import { settings } from "./core/settings.js";
import authRouter from "./modules/auth/api/routes.js";

const app = express();

app.use(express.json());


app.get("/", (_req, res) => {
  res.json({
    message: "API is running",
  });
});

app.use("/api/v1", authRouter)

app.listen(settings.port, () => {
  console.log(`Server running on port ${settings.port}`);
});
