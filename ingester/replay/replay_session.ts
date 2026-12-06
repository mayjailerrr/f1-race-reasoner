import { main } from "../src/cli";

main(["replay-session", ...process.argv.slice(2)])
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
