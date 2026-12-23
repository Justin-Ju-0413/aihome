// Agent Marketplace types and utilities

export interface AgentTemplate {
  id: string;
  name: string;
  category: 'development' | 'data-analysis' | 'content' | 'automation';
  description: string;
  tags: string[];
  author: string;
  usageCount: number;
  rating: number;
  content: string; // AGENTS.md or SKILL.md content
  type: 'agent' | 'skill';
  dependencies?: string[];
  compatibility?: string;
  license?: string;
}

export interface MarketplaceCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
  count: number;
}

export const CATEGORIES: MarketplaceCategory[] = [
  {
    id: 'development',
    name: '开发工具',
    description: '代码审查、测试、文档生成等开发辅助工具',
    icon: '💻',
    count: 0
  },
  {
    id: 'data-analysis',
    name: '数据分析',
    description: '数据处理、可视化、报告生成',
    icon: '📊',
    count: 0
  },
  {
    id: 'content',
    name: '内容创作',
    description: '写作、翻译、内容优化',
    icon: '✍️',
    count: 0
  },
  {
    id: 'automation',
    name: '自动化',
    description: '工作流自动化、任务调度',
    icon: '⚙️',
    count: 0
  }
];

// Built-in agent templates
export const AGENT_TEMPLATES: AgentTemplate[] = [
  // Development Tools
  {
    id: 'code-reviewer',
    name: 'Code Reviewer',
    category: 'development',
    description: '智能代码审查助手，检查代码质量、安全问题和最佳实践',
    tags: ['code-review', 'quality', 'security'],
    author: 'AIHome Team',
    usageCount: 156,
    rating: 4.8,
    type: 'agent',
    content: `# Code Reviewer

An intelligent code review assistant that checks code quality, security issues, and best practices.

## Capabilities

- Static code analysis
- Security vulnerability detection
- Performance optimization suggestions
- Code style enforcement
- Best practice recommendations

## Usage

Provide code snippets or file paths for review. The agent will analyze and provide detailed feedback with actionable suggestions.

## Dependencies

None
`,
    dependencies: []
  },
  {
    id: 'test-generator',
    name: 'Test Generator',
    category: 'development',
    description: '自动生成单元测试和集成测试代码',
    tags: ['testing', 'unit-test', 'tdd'],
    author: 'AIHome Team',
    usageCount: 142,
    rating: 4.7,
    type: 'skill',
    content: `---
name: test-generator
description: Automatic unit and integration test generator
compatibility: jest, vitest, pytest, go test
license: MIT
---

# Test Generator

Automatically generates unit and integration tests for your code.

## Features

- Unit test scaffolding
- Test case generation based on code analysis
- Edge case detection
- Mock object creation
- Coverage report interpretation

## Usage

Point to a function or class, and the agent will generate comprehensive test cases.
`,
    compatibility: 'jest, vitest, pytest, go test',
    license: 'MIT'
  },
  {
    id: 'doc-writer',
    name: 'Documentation Writer',
    category: 'development',
    description: '生成API文档、README和代码注释',
    tags: ['documentation', 'api-docs', 'readme'],
    author: 'AIHome Team',
    usageCount: 189,
    rating: 4.9,
    type: 'skill',
    content: `---
name: doc-writer
description: Generate API documentation, READMEs, and code comments
compatibility: any language
license: MIT
---

# Documentation Writer

Generates comprehensive documentation for your codebase.

## Capabilities

- API documentation generation
- README.md creation
- Inline code comments
- Architecture diagrams (Mermaid)
- Usage examples

## Usage

Provide code files or project structure, and get well-structured documentation.
`,
    compatibility: 'any language',
    license: 'MIT'
  },
  {
    id: 'refactoring-assistant',
    name: 'Refactoring Assistant',
    category: 'development',
    description: '代码重构建议和自动化重构',
    tags: ['refactoring', 'clean-code', 'optimization'],
    author: 'AIHome Team',
    usageCount: 98,
    rating: 4.6,
    type: 'agent',
    content: `# Refactoring Assistant

Suggests and applies code refactoring to improve maintainability and performance.

## Features

- Code smell detection
- Refactoring pattern suggestions
- Automated refactoring execution
- Impact analysis before changes
- Performance profiling

## Usage

Identify areas needing refactoring, and the agent will propose specific improvements with rationale.

## Dependencies

None
`,
    dependencies: []
  },
  {
    id: 'debug-helper',
    name: 'Debug Helper',
    category: 'development',
    description: '智能调试助手，分析错误日志和堆栈跟踪',
    tags: ['debugging', 'error-analysis', 'troubleshooting'],
    author: 'AIHome Team',
    usageCount: 203,
    rating: 4.8,
    type: 'agent',
    content: `# Debug Helper

Analyzes error logs and stack traces to identify root causes and suggest fixes.

## Capabilities

- Error log parsing
- Stack trace analysis
- Root cause identification
- Fix recommendations
- Known issue matching

## Usage

Paste error messages or logs, and get actionable debugging guidance.

## Dependencies

None
`,
    dependencies: []
  },

  // Data Analysis
  {
    id: 'data-cleaner',
    name: 'Data Cleaner',
    category: 'data-analysis',
    description: '数据清洗和预处理',
    tags: ['data-cleaning', 'preprocessing', 'etl'],
    author: 'AIHome Team',
    usageCount: 87,
    rating: 4.5,
    type: 'skill',
    content: `---
name: data-cleaner
description: Data cleaning and preprocessing
compatibility: pandas, dplyr, SQL
license: MIT
---

# Data Cleaner

Cleans and preprocesses raw data for analysis.

## Features

- Missing value handling
- Outlier detection
- Data normalization
- Duplicate removal
- Format standardization

## Usage

Provide dataset and cleaning requirements, get cleaned data ready for analysis.
`,
    compatibility: 'pandas, dplyr, SQL',
    license: 'MIT'
  },
  {
    id: 'chart-generator',
    name: 'Chart Generator',
    category: 'data-analysis',
    description: '生成数据可视化图表',
    tags: ['visualization', 'charts', 'dashboard'],
    author: 'AIHome Team',
    usageCount: 134,
    rating: 4.7,
    type: 'skill',
    content: `---
name: chart-generator
description: Generate data visualization charts
compatibility: matplotlib, plotly, d3.js, recharts
license: MIT
---

# Chart Generator

Creates beautiful and informative data visualizations.

## Capabilities

- Chart type recommendation based on data
- Interactive dashboard creation
- Custom color schemes
- Multi-axis plots
- Export to PNG/SVG/HTML

## Usage

Provide data and visualization goals, get production-ready charts.
`,
    compatibility: 'matplotlib, plotly, d3.js, recharts',
    license: 'MIT'
  },
  {
    id: 'sql-optimizer',
    name: 'SQL Optimizer',
    category: 'data-analysis',
    description: 'SQL查询优化和性能调优',
    tags: ['sql', 'optimization', 'database'],
    author: 'AIHome Team',
    usageCount: 76,
    rating: 4.6,
    type: 'agent',
    content: `# SQL Optimizer

Optimizes SQL queries for better performance and identifies indexing opportunities.

## Features

- Query execution plan analysis
- Index recommendations
- Query rewriting for optimization
- N+1 query detection
- Database-specific tuning

## Usage

Submit SQL queries and get optimization suggestions with estimated performance gains.

## Dependencies

None
`,
    dependencies: []
  },
  {
    id: 'report-generator',
    name: 'Report Generator',
    category: 'data-analysis',
    description: '生成数据分析报告',
    tags: ['reporting', 'analysis', 'insights'],
    author: 'AIHome Team',
    usageCount: 112,
    rating: 4.8,
    type: 'skill',
    content: `---
name: report-generator
description: Generate data analysis reports
compatibility: any
license: MIT
---

# Report Generator

Generates comprehensive data analysis reports with insights and recommendations.

## Features

- Automated insight extraction
- Executive summary generation
- Trend analysis
- Comparative analysis
- Export to PDF/HTML/Markdown

## Usage

Provide analysis results and get formatted reports ready for stakeholders.
`,
    compatibility: 'any',
    license: 'MIT'
  },
  {
    id: 'ml-advisor',
    name: 'ML Model Advisor',
    category: 'data-analysis',
    description: '机器学习模型选择和调优建议',
    tags: ['machine-learning', 'ml', 'model-selection'],
    author: 'AIHome Team',
    usageCount: 94,
    rating: 4.7,
    type: 'agent',
    content: `# ML Model Advisor

Recommends machine learning models and hyperparameters based on your data and problem type.

## Capabilities

- Problem type classification
- Model recommendation
- Hyperparameter tuning suggestions
- Feature engineering ideas
- Evaluation metric selection

## Usage

Describe your ML problem and dataset characteristics, get tailored model recommendations.

## Dependencies

None
`,
    dependencies: []
  },

  // Content Creation
  {
    id: 'blog-writer',
    name: 'Blog Writer',
    category: 'content',
    description: '技术博客文章撰写助手',
    tags: ['writing', 'blog', 'technical-writing'],
    author: 'AIHome Team',
    usageCount: 167,
    rating: 4.9,
    type: 'skill',
    content: `---
name: blog-writer
description: Technical blog post writing assistant
compatibility: markdown, html
license: MIT
---

# Blog Writer

Helps write engaging and informative technical blog posts.

## Features

- Topic research and outline generation
- SEO optimization
- Code snippet formatting
- Image and diagram suggestions
- Proofreading and style improvement

## Usage

Provide topic and key points, get a complete blog post draft.
`,
    compatibility: 'markdown, html',
    license: 'MIT'
  },
  {
    id: 'translator',
    name: 'Technical Translator',
    category: 'content',
    description: '技术文档翻译，支持多语言',
    tags: ['translation', 'i18n', 'localization'],
    author: 'AIHome Team',
    usageCount: 143,
    rating: 4.6,
    type: 'skill',
    content: `---
name: translator
description: Technical documentation translator supporting multiple languages
compatibility: any language
license: MIT
---

# Technical Translator

Translates technical documentation while preserving technical terminology and context.

## Features

- Context-aware translation
- Technical term consistency
- Code block preservation
- Markdown format retention
- Multi-language support (EN/ZH/JA/KO/ES/FR/DE)

## Usage

Provide source text and target language, get accurate technical translation.
`,
    compatibility: 'any language',
    license: 'MIT'
  },
  {
    id: 'readme-enhancer',
    name: 'README Enhancer',
    category: 'content',
    description: '优化项目README文件',
    tags: ['readme', 'documentation', 'markdown'],
    author: 'AIHome Team',
    usageCount: 201,
    rating: 4.8,
    type: 'skill',
    content: `---
name: readme-enhancer
description: Enhance project README files
compatibility: markdown
license: MIT
---

# README Enhancer

Improves README files to make projects more accessible and attractive.

## Features

- Structure optimization
- Badge suggestions (CI, coverage, version)
- Example code improvement
- Installation instruction clarity
- Contributing guidelines generation

## Usage

Provide existing README or project info, get an enhanced version.
`,
    compatibility: 'markdown',
    license: 'MIT'
  },
  {
    id: 'api-designer',
    name: 'API Designer',
    category: 'content',
    description: 'RESTful API设计和文档生成',
    tags: ['api', 'rest', 'openapi'],
    author: 'AIHome Team',
    usageCount: 88,
    rating: 4.5,
    type: 'agent',
    content: `# API Designer

Designs RESTful APIs following best practices and generates OpenAPI specifications.

## Capabilities

- Resource and endpoint design
- Request/response schema design
- Authentication strategy
- Rate limiting recommendations
- OpenAPI 3.0 spec generation

## Usage

Describe API requirements, get a complete API design with documentation.

## Dependencies

None
`,
    dependencies: []
  },
  {
    id: 'changelog-generator',
    name: 'Changelog Generator',
    category: 'content',
    description: '从git提交生成CHANGELOG',
    tags: ['changelog', 'git', 'release-notes'],
    author: 'AIHome Team',
    usageCount: 119,
    rating: 4.7,
    type: 'skill',
    content: `---
name: changelog-generator
description: Generate CHANGELOG from git commits
compatibility: git
license: MIT
---

# Changelog Generator

Automatically generates CHANGELOG.md from git commit history.

## Features

- Semantic commit parsing (conventional commits)
- Version grouping
- Breaking change highlighting
- Contributor attribution
- Release note formatting

## Usage

Point to git repository, get formatted changelog following Keep a Changelog format.
`,
    compatibility: 'git',
    license: 'MIT'
  },

  // Automation
  {
    id: 'ci-cd-generator',
    name: 'CI/CD Pipeline Generator',
    category: 'automation',
    description: '生成CI/CD配置文件',
    tags: ['ci-cd', 'github-actions', 'gitlab-ci'],
    author: 'AIHome Team',
    usageCount: 102,
    rating: 4.6,
    type: 'skill',
    content: `---
name: ci-cd-generator
description: Generate CI/CD configuration files
compatibility: GitHub Actions, GitLab CI, Jenkins, CircleCI
license: MIT
---

# CI/CD Pipeline Generator

Creates CI/CD pipeline configurations tailored to your project.

## Features

- Pipeline template generation
- Multi-platform support
- Test/build/deploy stages
- Security scanning integration
- Artifact management

## Usage

Specify project type and deployment target, get ready-to-use CI/CD config.
`,
    compatibility: 'GitHub Actions, GitLab CI, Jenkins, CircleCI',
    license: 'MIT'
  },
  {
    id: 'script-automator',
    name: 'Script Automator',
    category: 'automation',
    description: '生成自动化脚本（Bash/Python）',
    tags: ['scripting', 'automation', 'bash', 'python'],
    author: 'AIHome Team',
    usageCount: 127,
    rating: 4.7,
    type: 'skill',
    content: `---
name: script-automator
description: Generate automation scripts (Bash/Python)
compatibility: bash, python, powershell
license: MIT
---

# Script Automator

Creates automation scripts for repetitive tasks.

## Features

- Task workflow analysis
- Script generation (Bash/Python/PowerShell)
- Error handling
- Logging and monitoring
- Cron job scheduling

## Usage

Describe manual workflow, get automated script with documentation.
`,
    compatibility: 'bash, python, powershell',
    license: 'MIT'
  },
  {
    id: 'docker-composer',
    name: 'Docker Composer',
    category: 'automation',
    description: '生成Dockerfile和docker-compose配置',
    tags: ['docker', 'containerization', 'devops'],
    author: 'AIHome Team',
    usageCount: 156,
    rating: 4.8,
    type: 'skill',
    content: `---
name: docker-composer
description: Generate Dockerfile and docker-compose configurations
compatibility: Docker, Docker Compose
license: MIT
---

# Docker Composer

Generates optimized Docker configurations for your applications.

## Features

- Multi-stage Dockerfile creation
- Docker Compose service orchestration
- Security best practices
- Layer optimization
- Health check configuration

## Usage

Provide application stack details, get production-ready Docker configs.
`,
    compatibility: 'Docker, Docker Compose',
    license: 'MIT'
  },
  {
    id: 'deployment-checker',
    name: 'Deployment Checker',
    category: 'automation',
    description: '部署前检查清单和验证',
    tags: ['deployment', 'checklist', 'validation'],
    author: 'AIHome Team',
    usageCount: 83,
    rating: 4.5,
    type: 'agent',
    content: `# Deployment Checker

Validates deployment readiness and generates pre-deployment checklists.

## Capabilities

- Configuration validation
- Dependency check
- Database migration verification
- Environment variable audit
- Rollback plan generation

## Usage

Provide deployment plan, get comprehensive validation report and checklist.

## Dependencies

None
`,
    dependencies: []
  },
  {
    id: 'monitoring-setup',
    name: 'Monitoring Setup Assistant',
    category: 'automation',
    description: '配置应用监控和告警',
    tags: ['monitoring', 'observability', 'alerting'],
    author: 'AIHome Team',
    usageCount: 71,
    rating: 4.4,
    type: 'skill',
    content: `---
name: monitoring-setup
description: Configure application monitoring and alerting
compatibility: Prometheus, Grafana, Datadog, New Relic
license: MIT
---

# Monitoring Setup Assistant

Helps set up comprehensive monitoring and alerting for your applications.

## Features

- Metric selection
- Dashboard configuration
- Alert rule creation
- SLO/SLI definition
- Integration setup (Slack, PagerDuty)

## Usage

Describe your application and monitoring needs, get complete monitoring setup.
`,
    compatibility: 'Prometheus, Grafana, Datadog, New Relic',
    license: 'MIT'
  }
];

/**
 * Get templates by category
 */
export function getTemplatesByCategory(category: string): AgentTemplate[] {
  return AGENT_TEMPLATES.filter(t => t.category === category);
}

/**
 * Search templates by keyword
 */
export function searchTemplates(query: string): AgentTemplate[] {
  const lowerQuery = query.toLowerCase();
  return AGENT_TEMPLATES.filter(t =>
    t.name.toLowerCase().includes(lowerQuery) ||
    t.description.toLowerCase().includes(lowerQuery) ||
    t.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );
}

/**
 * Get template by ID
 */
export function getTemplateById(id: string): AgentTemplate | undefined {
  return AGENT_TEMPLATES.find(t => t.id === id);
}

/**
 * Get popular templates (top N by usage count)
 */
export function getPopularTemplates(limit: number = 5): AgentTemplate[] {
  return [...AGENT_TEMPLATES]
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, limit);
}

/**
 * Get top rated templates
 */
export function getTopRatedTemplates(limit: number = 5): AgentTemplate[] {
  return [...AGENT_TEMPLATES]
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit);
}
