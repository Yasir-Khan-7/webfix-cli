# WebFix CLI

```
  ██╗    ██╗███████╗██████╗ ███████╗██╗██╗  ██╗     █████╗ ██╗
  ██║    ██║██╔════╝██╔══██╗██╔════╝██║╚██╗██╔╝    ██╔══██╗██║
  ██║ █╗ ██║█████╗  ██████╔╝█████╗  ██║ ╚███╔╝     ███████║██║
  ██║███╗██║██╔══╝  ██╔══██╗██╔══╝  ██║ ██╔██╗     ██╔══██║██║
  ╚███╔███╔╝███████╗██████╔╝██║     ██║██╔╝ ██╗    ██║  ██║██║
   ╚══╝╚══╝ ╚══════╝╚═════╝ ╚═╝     ╚═╝╚═╝  ╚═╝    ╚═╝  ╚═╝╚═╝
```

**AI-Powered CLI for Website Analysis & Fixes**

Connect to any LLM (Ollama, OpenRouter, Groq, OpenAI, Anthropic) and use AI to analyze websites for SEO, Performance, Accessibility issues - then get actionable code fixes.

## Features

- 🦙 **Multi-LLM Support** - Ollama (local), OpenRouter, Groq, OpenAI, Anthropic
- 🔍 **AI-Powered Scanning** - Real browser analysis with AI interpretation
- 📊 **Deep Audits** - Score your site across 6 categories
- 🔧 **Code Fix Generation** - Get specific fixes for every issue
- 📸 **Smart Screenshots** - Capture pages with intelligent naming
- 💾 **Persistent Config** - API keys saved securely for reuse

## Quick Start

```bash
# Install dependencies
npm install

# Link globally (optional)
npm link

# Connect to an LLM
webfix connect --ollama          # Local AI (free, private)
webfix connect --openrouter      # Many models (GPT-4, Claude, Llama)
webfix connect --groq            # Ultra-fast (free tier)

# Scan a website
webfix scan https://yoursite.com

# Get a deep audit
webfix audit https://yoursite.com

# Generate fixes
webfix fix https://yoursite.com

# Take a screenshot
webfix screenshot https://yoursite.com
```

## Commands

### `webfix connect`

Connect to an LLM provider. Your choice and API keys are saved for future sessions.

```bash
webfix connect                    # Interactive selection
webfix connect --ollama           # Ollama (local, free)
webfix connect --ollama llama3    # Ollama with specific model
webfix connect --openrouter       # OpenRouter (needs API key)
webfix connect --groq             # Groq (free tier available)
webfix connect --openai           # OpenAI API
webfix connect --anthropic        # Anthropic API
```

### `webfix scan <url>`

Scan a website and get AI-powered analysis.

```bash
webfix scan https://example.com
webfix scan https://example.com --focus seo
webfix scan https://example.com --focus performance
webfix scan https://example.com --focus accessibility
```

**Output:** Creates `findings.md` with full analysis.

### `webfix audit <url>`

Deep audit across all categories with scores.

```bash
webfix audit https://example.com
webfix audit https://example.com --depth quick
webfix audit https://example.com --depth deep
```

**Categories scored:**
- 🔍 SEO (title, description, headings, meta tags)
- ⚡ Performance (DOM size, resources, scripts)
- ♿ Accessibility (alt text, landmarks, labels)
- 🔒 Security (inline scripts, iframes)
- 👤 UX (navigation, structure)
- 📝 Code Quality (doctype, best practices)

**Output:** Creates `findings.md` and `findings.json`.

### `webfix fix <url>`

Scan and generate specific code fixes.

```bash
webfix fix https://example.com
webfix fix https://example.com --project ./my-site
```

**Output:** Creates `findings.md` with copy-paste code fixes.

### `webfix screenshot <url>`

Capture webpage screenshots with smart naming.

```bash
webfix screenshot https://example.com
webfix screenshot https://example.com/about    # Saves as: about-example-....png
webfix screenshot https://example.com --full-page
webfix screenshot https://example.com --name homepage
webfix screenshot https://example.com --output ./images
webfix screenshot https://example.com --format jpeg --quality 90
```

**Smart naming:** Automatically names files based on URL path, H1, or page title.

### `webfix ask "<question>"`

Ask AI anything.

```bash
webfix ask "How do I improve my Core Web Vitals?"
webfix ask "What's the best meta description length?"
```

**Output:** Saves answer to `answer-YYYY-MM-DD.md`.

### `webfix status`

Check your current LLM connection.

```bash
webfix status
```

### `webfix disconnect`

Clear saved LLM configuration.

```bash
webfix disconnect
```

## LLM Providers

| Provider | Type | API Key | Best For |
|----------|------|---------|----------|
| **Ollama** | Local | No | Privacy, free, offline |
| **Groq** | Cloud | Yes | Speed (free tier) |
| **OpenRouter** | Cloud | Yes | Model variety |
| **OpenAI** | Cloud | Yes | GPT-4 quality |
| **Anthropic** | Cloud | Yes | Claude quality |

## Example Output

```
🔬 Deep AI Audit: https://example.com

════════════════════════════════════════════════════════════

📋 AUDIT RESULTS

Overall Score: 81/100
────────────────────────────────────────────────────────────
🔍 SEO             █████░░░░░ 50/100
⚡ Performance     ██████████ 100/100
♿ Accessibility   ████████░░ 80/100
🔒 Security        ██████████ 100/100
👤 User Experience █████░░░░░ 55/100
📝 Code Quality    ██████████ 100/100
────────────────────────────────────────────────────────────

❌ Critical Issues:
   • Missing meta description

⚠️ Warnings:
   • No canonical URL specified
   • Missing Open Graph title
   • No <nav> element found
```

## Requirements

- **Node.js** 18+
- **Browser** - Chrome, Edge, or Brave (auto-detected)
- **LLM** - One of:
  - [Ollama](https://ollama.ai) (recommended for local/free)
  - [OpenRouter](https://openrouter.ai) API key
  - [Groq](https://console.groq.com) API key
  - [OpenAI](https://platform.openai.com) API key
  - [Anthropic](https://console.anthropic.com) API key

## Installation

```bash
# Clone the repo
git clone https://github.com/yasir-khan-7/webfix-cli.git
cd webfix-cli

# Install dependencies
npm install

# Make it globally available
npm link

# Now use from anywhere
webfix --help
```

## Issues Detected

| Category | Issues Detected |
|----------|-----------------|
| **SEO** | Title, description, canonical, H1, OG tags, lang attribute |
| **Performance** | DOM size, inline scripts, resource count, JS heap |
| **Accessibility** | Alt text, landmarks, labels, lang, semantic HTML |
| **Security** | Inline scripts, iframes, mixed content |
| **UX** | Navigation, structure, interactive elements |
| **Code** | DOCTYPE, inline styles, best practices |

## File Structure

```
webfix-cli/
├── bin/
│   └── webfix.js           # CLI entry point
├── src/
│   ├── index.js            # Command definitions
│   ├── commands/           # Command implementations
│   │   ├── ai-scan.js      # Website scanning
│   │   ├── ai-audit.js     # Deep audits
│   │   ├── ai-fix.js       # Code fix generation
│   │   ├── ai-agent.js     # Ask AI questions
│   │   └── screenshot.js   # Screenshot capture
│   └── utils/
│       ├── llm-connector.js      # LLM provider management
│       ├── browser-launcher.js   # Browser detection/launch
│       ├── browser-connection.js # CDP connection
│       └── config.js             # Persistent config
├── package.json
└── README.md
```

## License

MIT

## Author

**Yasir Khan** - [@yasir-khan-7](https://github.com/yasir-khan-7)
