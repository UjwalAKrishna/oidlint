// Runs the built CLI on examples/ and writes website/demo-data.json.
// All terminal output in the demo comes from these runs and from files in examples/.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runCommand, writeDemoData } from './capture-helpers.mjs';

const fromRepo = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

async function oidlint(example, args, expectedCode) {
  const result = await runCommand(process.execPath, [fromRepo('dist/cli.js'), ...args], {
    cwd: fromRepo(`examples/${example}`),
  });
  if (result.code !== expectedCode) {
    throw new Error(`Expected exit code ${expectedCode} on ${example}, got ${result.code}\n${result.output}`);
  }
  return result;
}

const code = await oidlint('legacy', ['src', 'tools'], 1);
const data = await oidlint('legacy', ['db', 'hooks'], 1);
const ready = await oidlint('ready', ['--strict'], 0);
const before = await readFile(fromRepo('examples/legacy/tools/refs.py'), 'utf8');
const after = await readFile(fromRepo('examples/ready/tools/refs.py'), 'utf8');

const command = (text) => ({ type: 'command', text });
const output = (text) => ({ type: 'output', text });
const pause = (ms) => ({ type: 'pause', ms });

// The part of a report above the advice, which is what fits the social preview card.
const findings = code.output
  .slice(0, code.output.indexOf('How to fix'))
  .replace(/\s*(?:\u001b\[2m)?$/, '\n');

await writeDemoData(fromRepo('website/demo-data.json'), {
  product: 'oidlint',
  tagline: 'Find code that assumes a commit id is 40 characters.',
  install: 'npx oidlint',
  url: 'https://oidlint.pages.dev',
  accent: '#fbbf24',
  og: { command: 'npx oidlint src tools', text: findings },
  scenes: [
    {
      title: 'A parser from before SHA-256',
      caption: 'This cuts every id to 40 characters. In a SHA-256 repository an id has 64.',
      hold: 3500,
      steps: [command('cat tools/refs.py'), output(before)],
    },
    {
      title: 'Find every place that assumes 40',
      caption: 'Regexes, slices and length checks, with one line of advice per rule.',
      hold: 7500,
      steps: [command('npx oidlint src tools'), output(code.output)],
    },
    {
      title: 'Columns and constants too',
      caption: 'Exit code 1 fails CI. --json and --sarif feed other tools.',
      hold: 6000,
      steps: [
        command('npx oidlint db hooks'),
        output(data.output),
        pause(1200),
        command('echo "exit code $?"'),
        output(`exit code ${data.code}\n`),
      ],
    },
    {
      title: 'Code that handles both lengths passes',
      caption: 'The fixed parser accepts 40 and 64, so nothing is reported.',
      hold: 4500,
      steps: [command('cat tools/refs.py'), output(after), pause(1000), command('npx oidlint --strict'), output(ready.output)],
    },
  ],
});
