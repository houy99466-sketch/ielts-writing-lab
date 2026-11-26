"use strict";
const lab = require("../assets/writing-lab.js");
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  try {
    const command = JSON.parse(input);
    let result;
    switch (command.operation) {
      case "validate":
        result = lab.validateWorkspace(command.workspace);
        break;
      case "request": {
        const config = lab.configFrom(command.config);
        lab.validateEndpoint(config.endpoint);
        result = { config, body: lab.makeRequest(command.question, command.attempt, config) };
        break;
      }
      case "prompt":
        result = lab.makeRequest(command.question, command.attempt, {
          ...lab.DEFAULT_CONFIG,
          model: "MODEL_ID",
          vision: true,
        });
        break;
      case "response":
        result = lab.parseResponse(
          command.response,
          command.essay,
          command.task,
          command.apiKey || "",
        );
        break;
      case "library": {
        const workspace = lab.validateWorkspace(command.workspace);
        const questions = new Map(workspace.questions.map((question) => [question.id, question]));
        result = { records: [], images: {} };
        for (const attempt of workspace.attempts) {
          const entry = lab.toRecord(questions.get(attempt.questionId), attempt);
          result.records.push(entry.record);
          Object.assign(result.images, entry.images);
        }
        break;
      }
      default:
        throw new Error("Unknown bridge operation.");
    }
    process.stdout.write(JSON.stringify({ ok: true, result }));
  } catch (error) {
    process.stdout.write(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
});
