#!/usr/bin/env node

/**
 * OpenCode → Anthropic Bridge CLI
 * 
 * A command-line interface for managing the bridge server
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read package.json for version
const packageJson = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8'));

const program = new Command();

program
  .name('opencode-bridge')
  .description('CLI for OpenCode → Anthropic Bridge')
  .version(packageJson.version);

// Start command
program
  .command('start')
  .description('Start the bridge server')
  .option('-p, --port <port>', 'Server port', '3456')
  .option('-h, --host <host>', 'Server host', '127.0.0.1')
  .option('-d, --daemon', 'Run as daemon')
  .action(async (options) => {
    console.log(chalk.blue('🚀 Starting OpenCode → Anthropic Bridge...\n'));
    
    // Check required environment variables
    if (!process.env.OPENCODE_API_KEY) {
      console.error(chalk.red('❌ Error: OPENCODE_API_KEY environment variable is required'));
      console.log(chalk.yellow('   Get your API key at: https://opencode.ai/zen'));
      process.exit(1);
    }
    
    if (!process.env.BRIDGE_AUTH_TOKEN) {
      console.error(chalk.red('❌ Error: BRIDGE_AUTH_TOKEN environment variable is required'));
      console.log(chalk.yellow('   Set a secure token for authentication'));
      process.exit(1);
    }

    // Set environment variables from options
    const env = { ...process.env };
    if (options.port) env.PORT = options.port;
    if (options.host) env.HOST = options.host;

    console.log(chalk.gray(`   Port: ${options.port}`));
    console.log(chalk.gray(`   Host: ${options.host}`));
    console.log(chalk.gray(`   Model: opencode/minimax-m2.5-free\n`));

    if (options.daemon) {
      console.log(chalk.blue('Running as daemon...'));
      const child = spawn('node', ['bridge.mjs'], {
        detached: true,
        stdio: 'ignore',
        env
      });
      child.unref();
      console.log(chalk.green(`✅ Bridge started in background (PID: ${child.pid})`));
    } else {
      const bridge = spawn('node', ['bridge.mjs'], {
        stdio: 'inherit',
        env
      });
      
      bridge.on('close', (code) => {
        process.exit(code);
      });
    }
  });

// Status command
program
  .command('status')
  .description('Check bridge server status')
  .option('-u, --url <url>', 'Bridge URL', 'http://localhost:3456')
  .action(async (options) => {
    try {
      const response = await fetch(options.url);
      const data = await response.json();
      
      console.log(chalk.blue('📊 Bridge Status\n'));
      console.log(chalk.green('✅ Server is running'));
      console.log(chalk.gray(`   Status: ${data.status}`));
      console.log(chalk.gray(`   Bridge: ${data.bridge}`));
      console.log(chalk.gray(`   Model: ${data.model}`));
      console.log(chalk.gray(`   Active Sessions: ${data.sessions}`));
    } catch (error) {
      console.log(chalk.red('❌ Bridge is not running'));
      console.log(chalk.gray(`   Error: ${error.message}`));
      process.exit(1);
    }
  });

// Config command
program
  .command('config')
  .description('Show current configuration')
  .action(() => {
    console.log(chalk.blue('⚙️  Configuration\n'));
    
    const config = {
      'OPENCODE_API_KEY': process.env.OPENCODE_API_KEY ? '✅ Set' : '❌ Not set',
      'BRIDGE_AUTH_TOKEN': process.env.BRIDGE_AUTH_TOKEN ? '✅ Set' : '❌ Not set',
      'PORT': process.env.PORT || '3456 (default)',
      'HOST': process.env.HOST || '127.0.0.1 (default)',
      'ALLOWED_ORIGINS': process.env.ALLOWED_ORIGINS || '* (default)',
      'LOG_LEVEL': process.env.LOG_LEVEL || 'info (default)'
    };
    
    for (const [key, value] of Object.entries(config)) {
      console.log(chalk.gray(`   ${key}: ${value}`));
    }
    
    console.log(chalk.yellow('\n💡 Tip: Create a .env file to persist configuration'));
  });

// Setup command
program
  .command('setup')
  .description('Interactive setup wizard')
  .action(async () => {
    console.log(chalk.blue('🔧 Setup Wizard\n'));
    console.log(chalk.gray('This wizard will help you configure the bridge.\n'));
    
    console.log(chalk.yellow('1. Get your OpenCode API key:'));
    console.log(chalk.gray('   https://opencode.ai/zen\n'));
    
    console.log(chalk.yellow('2. Set environment variables:'));
    console.log(chalk.gray('   export OPENCODE_API_KEY=sk-xxx'));
    console.log(chalk.gray('   export BRIDGE_AUTH_TOKEN=your-secret-token\n'));
    
    console.log(chalk.yellow('3. Start the bridge:'));
    console.log(chalk.gray('   opencode-bridge start\n'));
    
    console.log(chalk.yellow('4. Use with Claude Code:'));
    console.log(chalk.gray('   ANTHROPIC_BASE_URL=http://localhost:3456 \\\'));
    console.log(chalk.gray('   ANTHROPIC_AUTH_TOKEN=your-secret-token \\\'));
    console.log(chalk.gray('   claude\n'));
    
    console.log(chalk.green('✅ Setup complete!'));
  });

program.parse();
