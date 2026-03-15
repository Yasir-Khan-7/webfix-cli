#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import ora from 'ora';
import { getConfig, setConfig } from './utils/config.js';
import { checkLLMConnection, connectLLM } from './utils/llm-connector.js';
import { runAIScan } from './commands/ai-scan.js';
import { runAIFix } from './commands/ai-fix.js';
import { runAIAudit } from './commands/ai-audit.js';
import { runAIAgent } from './commands/ai-agent.js';
import { screenshotCommand } from './commands/screenshot.js';

const program = new Command();

function printBanner() {
  console.log(chalk.cyan(`
  ██╗    ██╗███████╗██████╗ ███████╗██╗██╗  ██╗     █████╗ ██╗
  ██║    ██║██╔════╝██╔══██╗██╔════╝██║╚██╗██╔╝    ██╔══██╗██║
  ██║ █╗ ██║█████╗  ██████╔╝█████╗  ██║ ╚███╔╝     ███████║██║
  ██║███╗██║██╔══╝  ██╔══██╗██╔══╝  ██║ ██╔██╗     ██╔══██║██║
  ╚███╔███╔╝███████╗██████╔╝██║     ██║██╔╝ ██╗    ██║  ██║██║
   ╚══╝╚══╝ ╚══════╝╚═════╝ ╚═╝     ╚═╝╚═╝  ╚═╝    ╚═╝  ╚═╝╚═╝
`));
  console.log(chalk.whiteBright('  AI-Powered Web App Analyzer & Fixer\n'));
}

async function ensureLLMConnected() {
  const connection = await checkLLMConnection();
  
  if (!connection.connected) {
    console.log(chalk.yellow('\n⚠️  No LLM connected\n'));
    console.log(chalk.white('WebFix AI requires an LLM connection to analyze websites.'));
    console.log(chalk.white('Choose one of the available options:\n'));
    
    const connected = await connectLLM();
    if (!connected) {
      console.log(chalk.red('\nCannot proceed without LLM connection.'));
      process.exit(1);
    }
    return connected;
  }
  
  return connection;
}

function showConnectedCommands(llmName) {
  console.log(chalk.green(`\n✓ Connected to ${llmName}\n`));
  console.log(chalk.cyan('🤖 AI-Powered Commands Available:\n'));
  console.log(chalk.white(`  ${chalk.bold.cyan('webfix scan <url>')}        Scan website with AI analysis
  ${chalk.bold.cyan('webfix audit <url>')}       Deep multi-category audit  
  ${chalk.bold.cyan('webfix fix <url>')}         Generate code fixes
  ${chalk.bold.cyan('webfix screenshot <url>')}  Capture page screenshot
  ${chalk.bold.cyan('webfix ask "<question>"')}  Ask AI anything
`));
  console.log(chalk.blueBright('  All commands use your connected LLM for intelligent analysis.\n'));
}

program
  .name('webfix')
  .description('AI-powered Web App Analyzer & Fixer')
  .version('1.0.0');

// Main entry - connect and show options
program
  .command('start')
  .description('Start WebFix AI - Connect to LLM and begin')
  .action(async () => {
    printBanner();
    const connection = await ensureLLMConnected();
    showConnectedCommands(connection.name || getConfig('llmProvider'));
  });

// Connect to LLM
program
  .command('connect')
  .description('Connect to an LLM provider')
  .option('--ollama [model]', 'Connect via Ollama (local, free)')
  .option('--openrouter [model]', 'Connect via OpenRouter (many models)')
  .option('--groq [model]', 'Connect via Groq (fast, free tier)')
  .option('--openai [model]', 'Connect via OpenAI API')
  .option('--anthropic [model]', 'Connect via Anthropic API')
  .action(async (options) => {
    printBanner();
    
    let provider = null;
    let model = null;
    
    if (options.ollama !== undefined) {
      provider = 'ollama';
      model = typeof options.ollama === 'string' ? options.ollama : null;
    } else if (options.openrouter !== undefined) {
      provider = 'openrouter';
      model = typeof options.openrouter === 'string' ? options.openrouter : null;
    } else if (options.groq !== undefined) {
      provider = 'groq';
      model = typeof options.groq === 'string' ? options.groq : null;
    } else if (options.openai !== undefined) {
      provider = 'openai';
      model = typeof options.openai === 'string' ? options.openai : null;
    } else if (options.anthropic !== undefined) {
      provider = 'anthropic';
      model = typeof options.anthropic === 'string' ? options.anthropic : null;
    }
    
    const connected = await connectLLM(provider, model);
    
    if (connected) {
      showConnectedCommands(connected.name);
    }
  });

// AI-powered scan
program
  .command('scan')
  .description('AI-powered website scan')
  .argument('<url>', 'URL to scan')
  .option('--focus <area>', 'Focus area: seo, performance, accessibility, security, all')
  .action(async (url, options) => {
    printBanner();
    const connection = await ensureLLMConnected();
    await runAIScan(url, options, connection);
  });

// AI-powered audit
program
  .command('audit')
  .description('Deep AI audit with multiple analysis passes')
  .argument('<url>', 'URL to audit')
  .option('--depth <level>', 'Analysis depth: quick, standard, deep', 'standard')
  .action(async (url, options) => {
    printBanner();
    const connection = await ensureLLMConnected();
    await runAIAudit(url, options, connection);
  });

// AI-powered fix
program
  .command('fix')
  .description('AI-powered fix generation')
  .argument('<url>', 'URL to analyze')
  .option('--project <path>', 'Project directory to apply fixes', '.')
  .action(async (url, options) => {
    printBanner();
    const connection = await ensureLLMConnected();
    await runAIFix(url, options, connection);
  });

// Ask AI anything
program
  .command('ask')
  .description('Ask AI any question')
  .argument('<question>', 'Your question')
  .action(async (question) => {
    printBanner();
    const connection = await ensureLLMConnected();
    await runAIAgent(question, {}, connection);
  });

// Screenshot command
program
  .command('screenshot')
  .description('Capture webpage screenshot')
  .argument('<url>', 'URL to capture')
  .option('-n, --name <name>', 'Custom filename (without extension)')
  .option('-o, --output <dir>', 'Output directory', './screenshots')
  .option('-f, --full-page', 'Capture full page (not just viewport)')
  .option('-w, --wait <seconds>', 'Wait time before capture', '2')
  .option('--format <format>', 'Image format: png or jpeg', 'png')
  .option('--quality <number>', 'JPEG quality (1-100)', '80')
  .action(async (url, options) => {
    printBanner();
    await screenshotCommand(url, options);
  });

// Status
program
  .command('status')
  .description('Check LLM connection status')
  .action(async () => {
    printBanner();
    const connection = await checkLLMConnection();
    
    if (connection.connected) {
      console.log(chalk.green(`\n✓ Connected to ${connection.name}`));
      console.log(chalk.white(`  Provider: ${connection.provider}`));
      console.log(chalk.cyan(`  Model: ${connection.model || 'default'}`));
      if (connection.warning) {
        console.log(chalk.yellow(`  Warning: ${connection.warning}`));
      }
      console.log('');
      console.log(chalk.blueBright('  Change provider: webfix connect'));
      console.log(chalk.blueBright('  Quick connect: webfix connect --ollama'));
    } else {
      console.log(chalk.yellow('\n○ Not connected'));
      console.log(chalk.white('  Run: webfix connect'));
    }
  });

// Disconnect
program
  .command('disconnect')
  .description('Disconnect from LLM')
  .action(async () => {
    setConfig('llmConnected', false);
    setConfig('llmProvider', null);
    console.log(chalk.gray('\nDisconnected from LLM'));
  });

program.parse(process.argv);

// Show start prompt if no command
if (!process.argv.slice(2).length) {
  printBanner();
  
  (async () => {
    const connection = await checkLLMConnection();
    
    if (connection.connected) {
      showConnectedCommands(connection.name);
    } else {
      console.log(chalk.cyan('Welcome to WebFix AI!\n'));
      console.log(chalk.white('To get started, connect to an LLM:\n'));
      console.log(chalk.blueBright(`  ${chalk.bold('webfix connect')}              Interactive LLM selection`));
      console.log(chalk.blueBright(`  ${chalk.bold('webfix connect --ollama')}     Local AI (free, private)`));
      console.log(chalk.blueBright(`  ${chalk.bold('webfix connect --groq')}       Groq Cloud (fast, free tier)`));
      console.log(chalk.blueBright(`  ${chalk.bold('webfix connect --openrouter')} OpenRouter (many models)\n`));
      
      const { startNow } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'startNow',
          message: 'Would you like to connect to an LLM now?',
          default: true
        }
      ]);
      
      if (startNow) {
        const connected = await connectLLM();
        if (connected) {
          showConnectedCommands(connected.name);
        }
      }
    }
  })();
}
