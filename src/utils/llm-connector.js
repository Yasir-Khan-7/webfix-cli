import chalk from 'chalk';
import inquirer from 'inquirer';
import ora from 'ora';
import { execSync } from 'child_process';
import { getConfig, setConfig } from './config.js';

const LLM_PROVIDERS = {
  ollama: {
    name: 'Ollama',
    icon: '🦙',
    description: 'Local AI models (free, private)',
    requiresApiKey: false,
    checkRunning: 'http://localhost:11434/api/tags'
  },
  openrouter: {
    name: 'OpenRouter',
    icon: '🌐',
    description: 'Access many models (GPT-4, Claude, Llama)',
    requiresApiKey: true,
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    models: [
      { name: 'Claude 3.5 Sonnet (Best)', value: 'anthropic/claude-3.5-sonnet' },
      { name: 'GPT-4o', value: 'openai/gpt-4o' },
      { name: 'GPT-4o Mini (Fast & Cheap)', value: 'openai/gpt-4o-mini' },
      { name: 'Llama 3.1 70B', value: 'meta-llama/llama-3.1-70b-instruct' },
      { name: 'Llama 3.1 8B (Fast)', value: 'meta-llama/llama-3.1-8b-instruct' },
      { name: 'Mixtral 8x7B', value: 'mistralai/mixtral-8x7b-instruct' }
    ]
  },
  groq: {
    name: 'Groq',
    icon: '⚡',
    description: 'Ultra-fast inference (free tier available)',
    requiresApiKey: true,
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    models: [
      { name: 'Llama 3.1 70B (Best)', value: 'llama-3.1-70b-versatile' },
      { name: 'Llama 3.1 8B (Fast)', value: 'llama-3.1-8b-instant' },
      { name: 'Mixtral 8x7B', value: 'mixtral-8x7b-32768' },
      { name: 'Gemma 2 9B', value: 'gemma2-9b-it' }
    ]
  },
  openai: {
    name: 'OpenAI',
    icon: '🧠',
    description: 'GPT-4 and GPT-4o models',
    requiresApiKey: true,
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    models: [
      { name: 'GPT-4o (Recommended)', value: 'gpt-4o' },
      { name: 'GPT-4o Mini (Fast & Cheap)', value: 'gpt-4o-mini' },
      { name: 'GPT-4 Turbo', value: 'gpt-4-turbo' }
    ]
  },
  anthropic: {
    name: 'Anthropic',
    icon: '🔮',
    description: 'Claude models direct',
    requiresApiKey: true,
    baseUrl: 'https://api.anthropic.com/v1/messages',
    models: [
      { name: 'Claude 3.5 Sonnet (Recommended)', value: 'claude-3-5-sonnet-20241022' },
      { name: 'Claude 3 Opus', value: 'claude-3-opus-20240229' },
      { name: 'Claude 3 Haiku (Fast)', value: 'claude-3-haiku-20240307' }
    ]
  }
};

async function checkOllamaRunning() {
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    if (response.ok) {
      const data = await response.json();
      return { running: true, models: data.models || [] };
    }
  } catch {}
  return { running: false, models: [] };
}

export async function checkLLMConnection() {
  const provider = getConfig('llmProvider');
  const connected = getConfig('llmConnected');
  
  if (!provider || !connected) {
    return { connected: false };
  }
  
  const providerInfo = LLM_PROVIDERS[provider];
  
  // Verify Ollama is still running
  if (provider === 'ollama') {
    const status = await checkOllamaRunning();
    if (!status.running) {
      return { 
        connected: true, 
        provider,
        name: providerInfo?.name || provider,
        model: getConfig('llmModel'),
        warning: 'Ollama not running. Start with: ollama serve'
      };
    }
  }
  
  return {
    connected: true,
    provider,
    name: providerInfo?.name || provider,
    model: getConfig('llmModel')
  };
}

export async function connectLLM(preferredProvider = null, preferredModel = null) {
  console.log(chalk.cyan('🔌 Connect to LLM\n'));
  
  // Build choices
  const choices = [];
  
  // Check Ollama
  const ollamaStatus = await checkOllamaRunning();
  
  choices.push(new inquirer.Separator(chalk.green('── Local / Free ──')));
  
  if (ollamaStatus.running && ollamaStatus.models.length > 0) {
    choices.push({
      name: `🦙 Ollama - ${ollamaStatus.models.length} models available (free, local)`,
      value: 'ollama'
    });
  } else {
    choices.push({
      name: `🦙 Ollama - ${ollamaStatus.running ? 'No models installed' : 'Not running'} (install: ollama.ai)`,
      value: 'ollama',
      disabled: !ollamaStatus.running ? 'Start with: ollama serve' : 'Run: ollama pull llama3'
    });
  }
  
  choices.push(new inquirer.Separator(chalk.yellow('── API Providers ──')));
  
  // API providers
  for (const [key, provider] of Object.entries(LLM_PROVIDERS)) {
    if (provider.requiresApiKey) {
      const savedKey = getConfig(`${key}ApiKey`);
      const keyStatus = savedKey ? chalk.green('(key saved)') : chalk.yellow('(needs API key)');
      choices.push({
        name: `${provider.icon} ${provider.name} - ${provider.description} ${keyStatus}`,
        value: key
      });
    }
  }
  
  let selectedProvider = preferredProvider;
  
  if (!selectedProvider) {
    const { provider } = await inquirer.prompt([
      {
        type: 'list',
        name: 'provider',
        message: 'Select LLM provider:',
        choices
      }
    ]);
    selectedProvider = provider;
  }
  
  const providerInfo = LLM_PROVIDERS[selectedProvider];
  
  try {
    if (selectedProvider === 'ollama') {
      return await setupOllama(ollamaStatus, preferredModel);
    } else {
      return await setupAPIProvider(selectedProvider, providerInfo, preferredModel);
    }
  } catch (error) {
    console.log(chalk.red(`\n✗ Failed to connect: ${error.message}`));
    return false;
  }
}

async function setupOllama(status, preferredModel) {
  if (!status.running) {
    console.log(chalk.yellow('\n⚠️ Ollama is not running'));
    console.log(chalk.white('  Start Ollama: ollama serve'));
    console.log(chalk.white('  Then run: webfix connect\n'));
    return false;
  }
  
  if (status.models.length === 0) {
    console.log(chalk.yellow('\n⚠️ No models installed'));
    console.log(chalk.white('  Install a model: ollama pull llama3'));
    console.log(chalk.white('  Or: ollama pull mistral\n'));
    return false;
  }
  
  let model = preferredModel;
  
  if (!model) {
    // Auto-select if only one model available
    if (status.models.length === 1) {
      model = status.models[0].name;
      console.log(chalk.cyan(`  Auto-selected: ${model}\n`));
    } else {
      const { selectedModel } = await inquirer.prompt([
        {
          type: 'list',
          name: 'selectedModel',
          message: 'Select Ollama model:',
          choices: status.models.map(m => ({
            name: `${m.name} (${formatSize(m.size)})`,
            value: m.name
          }))
        }
      ]);
      model = selectedModel;
    }
  }
  
  setConfig('llmProvider', 'ollama');
  setConfig('llmModel', model);
  setConfig('llmConnected', true);
  setConfig('llmBaseUrl', 'http://localhost:11434');
  
  console.log(chalk.green(`\n✓ Connected to Ollama`));
  console.log(chalk.cyan(`  Model: ${model}`));
  console.log(chalk.blueBright('  Local AI - your data stays private\n'));
  
  return {
    connected: true,
    provider: 'ollama',
    name: 'Ollama',
    model
  };
}

async function setupAPIProvider(provider, providerInfo, preferredModel) {
  // Check for saved API key
  let apiKey = getConfig(`${provider}ApiKey`);
  
  if (!apiKey) {
    console.log(chalk.cyan(`\n${providerInfo.icon} ${providerInfo.name} Setup\n`));
    
    // Show where to get API key
    const keyUrls = {
      openrouter: 'https://openrouter.ai/keys',
      groq: 'https://console.groq.com/keys',
      openai: 'https://platform.openai.com/api-keys',
      anthropic: 'https://console.anthropic.com/settings/keys'
    };
    
    console.log(chalk.blueBright(`  Get your API key: ${keyUrls[provider]}\n`));
    
    const { key } = await inquirer.prompt([
      {
        type: 'password',
        name: 'key',
        message: `Enter ${providerInfo.name} API key:`,
        mask: '*',
        validate: input => input.length > 10 ? true : 'API key seems too short'
      }
    ]);
    apiKey = key;
    
    // Save the API key
    setConfig(`${provider}ApiKey`, apiKey);
    console.log(chalk.green('  ✓ API key saved'));
  }
  
  // Select model
  let model = preferredModel;
  
  if (!model && providerInfo.models) {
    const { selectedModel } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selectedModel',
        message: `Select ${providerInfo.name} model:`,
        choices: providerInfo.models
      }
    ]);
    model = selectedModel;
  }
  
  setConfig('llmProvider', provider);
  setConfig('llmModel', model);
  setConfig('llmConnected', true);
  setConfig('llmApiKey', apiKey);
  setConfig('llmBaseUrl', providerInfo.baseUrl);
  
  console.log(chalk.green(`\n✓ Connected to ${providerInfo.name}`));
  console.log(chalk.cyan(`  Model: ${model}`));
  
  return {
    connected: true,
    provider,
    name: providerInfo.name,
    model
  };
}

export async function callConnectedLLM(prompt, options = {}) {
  const provider = getConfig('llmProvider');
  
  if (!provider) {
    throw new Error('No LLM connected. Run: webfix connect');
  }
  
  switch (provider) {
    case 'ollama':
      return callOllama(prompt, options);
    case 'openrouter':
      return callOpenRouter(prompt, options);
    case 'groq':
      return callGroq(prompt, options);
    case 'openai':
      return callOpenAI(prompt, options);
    case 'anthropic':
      return callAnthropic(prompt, options);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}

async function callOllama(prompt, options) {
  const baseUrl = getConfig('llmBaseUrl') || 'http://localhost:11434';
  const model = getConfig('llmModel') || 'llama3';
  
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  
  try {
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          temperature: 0.7,
          num_predict: options.maxTokens || 2000
        }
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.response;
  } catch (error) {
    clearTimeout(timeout);
    if (error.name === 'AbortError') {
      throw new Error('Request timeout (2 min). Try a smaller model.');
    }
    throw error;
  }
}

async function callOpenRouter(prompt, options) {
  const apiKey = getConfig('llmApiKey') || getConfig('openrouterApiKey');
  const model = getConfig('llmModel') || 'meta-llama/llama-3.1-8b-instruct';
  
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://webfix.ai',
      'X-Title': 'WebFix AI'
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are an expert web developer and SEO analyst. Provide specific, actionable advice with code examples.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: options.maxTokens || 2000
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`OpenRouter error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function callGroq(prompt, options) {
  const apiKey = getConfig('llmApiKey') || getConfig('groqApiKey');
  const model = getConfig('llmModel') || 'llama-3.1-8b-instant';
  
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are an expert web developer and SEO analyst. Provide specific, actionable advice with code examples.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: options.maxTokens || 2000
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`Groq error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function callOpenAI(prompt, options) {
  const apiKey = getConfig('llmApiKey') || getConfig('openaiApiKey');
  const model = getConfig('llmModel') || 'gpt-4o-mini';
  
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are an expert web developer and SEO analyst. Provide specific, actionable advice with code examples.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: options.maxTokens || 2000
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`OpenAI error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function callAnthropic(prompt, options) {
  const apiKey = getConfig('llmApiKey') || getConfig('anthropicApiKey');
  const model = getConfig('llmModel') || 'claude-3-5-sonnet-20241022';
  
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: options.maxTokens || 2000,
      messages: [{ role: 'user', content: prompt }],
      system: 'You are an expert web developer and SEO analyst. Provide specific, actionable advice with code examples.'
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`Anthropic error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

function formatSize(bytes) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)}GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)}MB`;
  return `${bytes}B`;
}
