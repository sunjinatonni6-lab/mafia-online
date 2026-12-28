async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    console.log("MONGODB_URI not set: running with in-memory rooms and match history.");
    return;
  }
  try {
    const mongoose = require("mongoose");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    console.error("The server will continue with in-memory game state.");
  }
}
module.exports = { connectDatabase };
