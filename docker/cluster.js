const cluster = require("node:cluster");
const os = require("node:os");

const requested = Number(process.env.WEB_CONCURRENCY);
const cpuCount = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
const workers = Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : Math.min(Math.max(cpuCount, 1), 8);

if (cluster.isPrimary && workers > 1) {
  console.log(`[ufuq-cluster] primary ${process.pid} starting ${workers} workers`);
  for (let i = 0; i < workers; i++) {
    cluster.fork();
  }
  cluster.on("exit", (worker, code, signal) => {
    console.warn(`[ufuq-cluster] worker ${worker.process.pid} exited (code=${code}, signal=${signal}), restarting`);
    cluster.fork();
  });
} else {
  require("./server.js");
}
