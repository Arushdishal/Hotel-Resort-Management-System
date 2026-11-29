const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const { createInitialAdmin } = require("../server");

async function main() {
    const prompt = readline.createInterface({ input: stdin, output: stdout });
    try {
        const name = await prompt.question("Administrator name: ");
        const email = await prompt.question("Administrator email: ");
        const password = await prompt.question("Password (at least 12 characters): ");
        const user = await createInitialAdmin({ name, email, password });
        stdout.write(`Administrator account created for ${user.email}.\n`);
    } finally {
        prompt.close();
    }
}

main().catch((error) => {
    console.error(`Could not create administrator: ${error.message}`);
    process.exitCode = 1;
});
