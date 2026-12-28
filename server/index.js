require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");
const { registerSockets } = require("./sockets/register");
const { connectDatabase } = require("./services/database");

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const io = new Server(server, { cors: { origin: allowedOrigin, methods: ["GET","POST"] }, maxHttpBufferSize: 1e6 });
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: "20kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 120 }));
app.use(express.static(path.join(__dirname, "../public")));
app.get("/api/health", (_req,res)=>res.json({ok:true,service:"MAFIA",time:new Date().toISOString()}));
app.get("*", (_req,res)=>res.sendFile(path.join(__dirname,"../public/index.html")));

registerSockets(io);
const port = Number(process.env.PORT || 3000);
connectDatabase().finally(()=>server.listen(port, ()=>console.log(`MAFIA running on http://localhost:${port}`)));
process.on("SIGTERM",()=>server.close());
