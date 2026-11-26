/**
 * Cliente UCI do Stockfish 19 lite (single-thread).
 * Arquivos: vendor/stockfish-19-lite-single.js + .wasm (GPL-3.0).
 * Uma busca por vez; um pedido novo interrompe o anterior.
 */
(function (global) {
  const WORKER_URL = "./vendor/stockfish-19-lite-single.js";

  function linesOf(data) {
    if (typeof data !== "string") return [];
    return data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function parseInfo(line) {
    if (!line.startsWith("info ") || line.indexOf(" score ") === -1) return null;
    if (line.indexOf(" lowerbound") !== -1 || line.indexOf(" upperbound") !== -1) return null;
    const depth = /(?:^|\s)depth (\d+)/.exec(line);
    const mate = /(?:^|\s)score mate (-?\d+)/.exec(line);
    const cp = /(?:^|\s)score cp (-?\d+)/.exec(line);
    const pv = /(?:^|\s)pv (\S+)/.exec(line);
    if (!mate && !cp) return null;
    return {
      depth: depth ? Number(depth[1]) : 0,
      cp: cp ? Number(cp[1]) : null,
      mate: mate ? Number(mate[1]) : null,
      bestUci: pv ? pv[1] : null,
    };
  }

  function create() {
    let worker = null;
    let boot = null;
    let current = null;
    let seq = 0;
    let configured = false;

    function launch(job) {
      current = job;
      worker.postMessage("position fen " + job.fen);
      worker.postMessage("go depth " + job.depthWanted);
    }

    function finish(job, result) {
      job.resolve(result);
      if (!job.next) return;
      if (job.next.id !== seq) {
        job.next.resolve({ discarded: true, fen: job.next.fen });
        return;
      }
      launch(job.next);
    }

    function handleLine(line) {
      if (!current) return;
      if (line.startsWith("info ")) {
        const info = parseInfo(line);
        if (!info) return;
        if (info.depth) current.depth = info.depth;
        if (info.mate != null) current.mate = info.mate;
        else if (info.cp != null) {
          current.mate = null;
          current.cp = info.cp;
        }
        if (info.bestUci) current.bestUci = info.bestUci;
        if (current.onInfo) {
          current.onInfo({
            depth: current.depth,
            cp: current.cp,
            mate: current.mate,
            bestUci: current.bestUci,
          });
        }
        return;
      }
      if (!line.startsWith("bestmove")) return;
      const parts = line.split(/\s+/);
      const uci = parts[1] && parts[1] !== "(none)" ? parts[1] : current.bestUci;
      const job = current;
      current = null;
      finish(job, {
        discarded: !!job.discarded,
        fen: job.fen,
        bestUci: uci || null,
        cp: job.cp,
        mate: job.mate,
        depth: job.depth || 0,
      });
    }

    function onMessage(ev) {
      for (const line of linesOf(ev.data)) {
        if (boot && !boot.settled && line === "readyok") {
          boot.settled = true;
          boot.resolve();
        }
        handleLine(line);
      }
    }

    function ensure() {
      if (boot) return boot.promise;
      if (typeof Worker === "undefined") {
        return Promise.reject(new Error("Web Worker indisponível"));
      }
      worker = new Worker(WORKER_URL);
      let resolveBoot;
      let rejectBoot;
      const promise = new Promise((resolve, reject) => {
        resolveBoot = resolve;
        rejectBoot = reject;
      });
      boot = { promise, settled: false, resolve: resolveBoot, reject: rejectBoot };
      const timer = setTimeout(() => {
        if (!boot.settled) {
          boot.settled = true;
          rejectBoot(new Error("Motor não respondeu"));
        }
      }, 25000);
      boot.resolve = () => {
        clearTimeout(timer);
        resolveBoot();
      };
      worker.onmessage = onMessage;
      worker.onerror = () => {
        if (!boot.settled) {
          boot.settled = true;
          clearTimeout(timer);
          rejectBoot(new Error("Falha ao iniciar o motor"));
        }
      };
      worker.postMessage("uci");
      worker.postMessage("isready");
      return promise;
    }

    function analyze(fen, opts) {
      const depthWanted = (opts && opts.depth) || 10;
      const onInfo = opts && opts.onInfo;
      const id = ++seq;
      return ensure().then(
        () =>
          new Promise((resolve) => {
            if (!configured) {
              configured = true;
              worker.postMessage("setoption name Hash value 16");
            }
            const job = {
              id,
              fen,
              resolve,
              onInfo,
              depthWanted,
              discarded: false,
              next: null,
              cp: null,
              mate: null,
              bestUci: null,
              depth: 0,
            };
            if (id !== seq) {
              resolve({ discarded: true, fen });
              return;
            }
            if (current) {
              current.discarded = true;
              if (current.next) current.next.resolve({ discarded: true, fen: current.next.fen });
              current.next = job;
              worker.postMessage("stop");
              return;
            }
            launch(job);
          })
      );
    }

    return { ensure, analyze };
  }

  global.StockfishClient = { create };
})(typeof window !== "undefined" ? window : globalThis);
