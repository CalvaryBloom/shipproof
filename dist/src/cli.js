#!/usr/bin/env node
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { analyzeProject, SHIPPROOF_VERSION } from "./analyze.js";
import { renderJson } from "./reporters/json.js";
import { renderSarif } from "./reporters/sarif.js";
import { renderTerminal } from "./reporters/terminal.js";
const help = `ShipProof ${SHIPPROOF_VERSION}

Zero-config release readiness checks for AI-assisted projects.

Usage:
  shipproof [path] [options]

Options:
  --json              Print machine-readable JSON
  --sarif             Print SARIF 2.1.0 for code scanning
  --no-color          Disable ANSI colors
  --no-fail           Exit with code 0 even when blocking issues are found
  --min-score <n>     Exit with code 1 when the score is below <n> (0-100)
  -h, --help          Show help
  -v, --version
                      Show the version

Examples:
  shipproof
  shipproof ./my-project
  shipproof --json > shipproof-report.json
  shipproof --sarif --no-fail > shipproof.sarif
`;
function parseMinScore(rawValue, flag) {
    if (rawValue === undefined) {
        throw new Error(`${flag} requires a value between 0 and 100.`);
    }
    const value = Number(rawValue);
    if (!Number.isInteger(value)) {
        throw new Error(`${flag} must be an integer between 0 and 100, got '${rawValue}'.`);
    }
    if (value < 0 || value > 100) {
        throw new Error(`${flag} must be between 0 and 100, got '${rawValue}'.`);
    }
    return value;
}
function parseArguments(arguments_) {
    let target = ".";
    let targetWasSet = false;
    let json = false;
    let sarif = false;
    let color = process.stdout.isTTY && process.env.NO_COLOR === undefined;
    let failOnIssues = true;
    let minScore;
    let showHelp = false;
    let showVersion = false;
    let index = 0;
    while (index < arguments_.length) {
        const argument = arguments_[index];
        if (argument === undefined)
            break;
        if (argument === "--json")
            json = true;
        else if (argument === "--sarif")
            sarif = true;
        else if (argument === "--no-color")
            color = false;
        else if (argument === "--no-fail")
            failOnIssues = false;
        else if (argument === "--min-score") {
            index += 1;
            minScore = parseMinScore(arguments_[index], "--min-score");
        }
        else if (argument === "--help" || argument === "-h")
            showHelp = true;
        else if (argument === "--version" || argument === "-v")
            showVersion = true;
        else if (argument.startsWith("-"))
            throw new Error(`Unknown option: ${argument}`);
        else if (targetWasSet)
            throw new Error("Only one project path can be analyzed at a time.");
        else {
            target = argument;
            targetWasSet = true;
        }
        index += 1;
    }
    if (json && sarif)
        throw new Error("--json and --sarif cannot be used together.");
    return {
        target,
        json,
        sarif,
        color,
        failOnIssues,
        ...(minScore !== undefined ? { minScore } : {}),
        help: showHelp,
        version: showVersion,
    };
}
function main() {
    let options;
    try {
        options = parseArguments(process.argv.slice(2));
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Invalid arguments.";
        process.stderr.write(`shipproof: ${message}\nTry 'shipproof --help'.\n`);
        process.exitCode = 2;
        return;
    }
    if (options.help) {
        process.stdout.write(help);
        return;
    }
    if (options.version) {
        process.stdout.write(`${SHIPPROOF_VERSION}\n`);
        return;
    }
    const target = resolve(options.target);
    try {
        if (!statSync(target).isDirectory())
            throw new Error("The target is not a directory.");
    }
    catch {
        process.stderr.write(`shipproof: Cannot analyze '${options.target}': directory not found.\n`);
        process.exitCode = 2;
        return;
    }
    const result = analyzeProject(target);
    const output = options.json
        ? `${renderJson(result)}\n`
        : options.sarif
            ? `${renderSarif(result)}\n`
            : renderTerminal(result, options.color);
    process.stdout.write(output);
    if (options.failOnIssues) {
        const belowMinScore = options.minScore !== undefined && result.score < options.minScore;
        if (result.summary.failed > 0 || belowMinScore)
            process.exitCode = 1;
    }
}
process.stdout.on("error", (error) => {
    if (error.code === "EPIPE")
        process.exit(0);
    throw error;
});
main();
//# sourceMappingURL=cli.js.map