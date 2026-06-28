// Simple coloured logger — easier to read than plain console.log in Docker logs

const RESET  = "\x1b[0m";
const BOLD   = "\x1b[1m";
const RED    = "\x1b[31m";
const GREEN  = "\x1b[32m";
const YELLOW = "\x1b[33m";
const BLUE   = "\x1b[34m";
const CYAN   = "\x1b[36m";
const GRAY   = "\x1b[90m";

function ts() {
  return GRAY + new Date().toISOString().replace("T", " ").slice(0, 19) + RESET;
}

const logger = {
  info:    (...args) => console.log( ts(), BLUE  + "[INFO]"  + RESET, ...args),
  success: (...args) => console.log( ts(), GREEN + "[OK]"    + RESET, ...args),
  warn:    (...args) => console.warn( ts(), YELLOW+ "[WARN]"  + RESET, ...args),
  error:   (...args) => console.error(ts(), RED   + "[ERROR]" + RESET, ...args),
  crash:   (...args) => console.log( ts(), BOLD + RED + "[CRASH]" + RESET, ...args),
  event:   (...args) => console.log( ts(), CYAN  + "[EVENT]" + RESET, ...args),
  debug:   (...args) => { if (process.env.DEBUG) console.log(ts(), GRAY + "[DEBUG]" + RESET, ...args); },
};

module.exports = logger;
