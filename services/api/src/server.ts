import "dotenv/config";
import app from "./app.js";

const PORT = Number(process.env.PORT) || 8000;

app.listen(PORT, () => {
  console.log(`ShopMate API is running at http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});