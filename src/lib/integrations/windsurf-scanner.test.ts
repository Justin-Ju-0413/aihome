import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, writeFile, rm } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { WindsurfScanner } from './windsurf-scanner';

describe('WindsurfScanner', () => {
  let testDir: string;
  let scanner: WindsurfScanner;

  beforeEach(async () => {
    // Create a temporary test directory
    testDir = join(tmpdir(), `windsurf-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });

    // Mock the scanner to use our test directory
    scanner = new WindsurfScanner();
    // Override getConfigPaths to return test directory
    scanner.getConfigPaths = () => [testDir];
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      await rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it('should return empty array when IDE is not installed', async () => {
    // Use a non-existent path
    scanner.getConfigPaths = () => [join(testDir, 'nonexistent')];

    const result = await scanner.scan();

    expect(result).toEqual([]);
  });

  it('should return empty array when no configurations exist', async () => {
    // Test directory exists but is empty
    const result = await scanner.scan();

    expect(result).toEqual([]);
  });

  it('should scan cascade JSON files', async () => {
    // Create cascades directory with a test file
    const cascadesDir = join(testDir, 'cascades');
    await mkdir(cascadesDir, { recursive: true });

    const cascadeConfig = {
      name: 'Test Cascade',
      description: 'A test cascade configuration',
      cascade: 'test-flow',
      steps: ['step1', 'step2'],
    };

    await writeFile(
      join(cascadesDir, 'test-cascade.json'),
      JSON.stringify(cascadeConfig, null, 2)
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      name: 'Test Cascade',
      description: 'A test cascade configuration',
      type: 'cascade',
      source: 'windsurf',
    });
    expect(result[0].sourcePath).toContain('test-cascade.json');
    expect(result[0].config).toMatchObject(cascadeConfig);
  });

  it('should scan agent JSON files', async () => {
    // Create agents directory with a test file
    const agentsDir = join(testDir, 'agents');
    await mkdir(agentsDir, { recursive: true });

    const agentConfig = {
      name: 'Code Reviewer',
      description: 'Reviews code for quality',
      instructions: 'Review all code changes carefully',
      tools: ['linter', 'formatter'],
    };

    await writeFile(
      join(agentsDir, 'reviewer.json'),
      JSON.stringify(agentConfig, null, 2)
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      name: 'Code Reviewer',
      description: 'Reviews code for quality',
      type: 'agent',
      source: 'windsurf',
    });
    expect(result[0].sourcePath).toContain('reviewer.json');
  });

  it('should parse simple YAML cascade files', async () => {
    const cascadesDir = join(testDir, 'cascades');
    await mkdir(cascadesDir, { recursive: true });

    const yamlContent = `name: Deploy Flow
description: Automated deployment workflow
cascade: deploy
steps: build, test, deploy`;

    await writeFile(join(cascadesDir, 'deploy.yaml'), yamlContent);

    const result = await scanner.scan();

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Deploy Flow');
    expect(result[0].description).toBe('Automated deployment workflow');
    expect(result[0].type).toBe('cascade');
  });

  it('should handle invalid JSON gracefully', async () => {
    const agentsDir = join(testDir, 'agents');
    await mkdir(agentsDir, { recursive: true });

    // Write invalid JSON
    await writeFile(join(agentsDir, 'broken.json'), '{ invalid json ');

    // Write valid JSON
    const validConfig = {
      name: 'Valid Agent',
      description: 'This one works',
    };
    await writeFile(
      join(agentsDir, 'valid.json'),
      JSON.stringify(validConfig, null, 2)
    );

    const result = await scanner.scan();

    // Should get the valid agent, invalid one is skipped
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Valid Agent');
  });

  it('should aggregate agents from multiple sources', async () => {
    // Create cascades
    const cascadesDir = join(testDir, 'cascades');
    await mkdir(cascadesDir, { recursive: true });
    await writeFile(
      join(cascadesDir, 'cascade1.json'),
      JSON.stringify({ name: 'Cascade 1', cascade: 'c1' })
    );
    await writeFile(
      join(cascadesDir, 'cascade2.json'),
      JSON.stringify({ name: 'Cascade 2', cascade: 'c2' })
    );

    // Create agents
    const agentsDir = join(testDir, 'agents');
    await mkdir(agentsDir, { recursive: true });
    await writeFile(
      join(agentsDir, 'agent1.json'),
      JSON.stringify({ name: 'Agent 1', description: 'First agent' })
    );
    await writeFile(
      join(agentsDir, 'agent2.json'),
      JSON.stringify({ name: 'Agent 2', description: 'Second agent' })
    );
    await writeFile(
      join(agentsDir, 'agent3.json'),
      JSON.stringify({ name: 'Agent 3', description: 'Third agent' })
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(5);
    expect(result.filter((a) => a.type === 'cascade')).toHaveLength(2);
    expect(result.filter((a) => a.type === 'agent')).toHaveLength(3);
  });

  it('should scan User directory settings', async () => {
    const userDir = join(testDir, 'User');
    await mkdir(userDir, { recursive: true });

    const settings = {
      'windsurf.cascades': [
        {
          name: 'Settings Cascade',
          description: 'From settings.json',
          enabled: true,
        },
      ],
      'windsurf.agents': [
        {
          name: 'Settings Agent',
          instructions: 'Agent defined in settings',
        },
      ],
    };

    await writeFile(join(userDir, 'settings.json'), JSON.stringify(settings, null, 2));

    const result = await scanner.scan();

    expect(result).toHaveLength(2);
    expect(result.find((a) => a.name === 'Settings Cascade')).toBeDefined();
    expect(result.find((a) => a.name === 'Settings Agent')).toBeDefined();
  });

  it('should generate unique IDs for different agents', async () => {
    const agentsDir = join(testDir, 'agents');
    await mkdir(agentsDir, { recursive: true });

    await writeFile(
      join(agentsDir, 'agent1.json'),
      JSON.stringify({ name: 'Agent', description: 'First' })
    );
    await writeFile(
      join(agentsDir, 'agent2.json'),
      JSON.stringify({ name: 'Agent', description: 'Second' })
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(2);
    expect(result[0].id).not.toBe(result[1].id);
  });

  it('should not collide when filenames share the same prefix', async () => {
    const agentsDir = join(testDir, 'agents');
    await mkdir(agentsDir, { recursive: true });

    await writeFile(
      join(agentsDir, 'code-review-frontend.json'),
      JSON.stringify({ name: 'Frontend Reviewer', description: 'Reviews frontend' })
    );
    await writeFile(
      join(agentsDir, 'code-review-backend.json'),
      JSON.stringify({ name: 'Backend Reviewer', description: 'Reviews backend' })
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(2);
    expect(new Set(result.map((a) => a.id)).size).toBe(2);
  });

  it('should not collide for cascades or settings entries with shared prefixes', async () => {
    const cascadesDir = join(testDir, 'cascades');
    const userDir = join(testDir, 'User');
    await mkdir(cascadesDir, { recursive: true });
    await mkdir(userDir, { recursive: true });

    await writeFile(
      join(cascadesDir, 'code-review-frontend.json'),
      JSON.stringify({ name: 'Frontend Cascade', cascade: 'fe' })
    );
    await writeFile(
      join(cascadesDir, 'code-review-backend.json'),
      JSON.stringify({ name: 'Backend Cascade', cascade: 'be' })
    );
    await writeFile(
      join(userDir, 'settings.json'),
      JSON.stringify({
        'windsurf.cascades': [
          { name: 'settings-cascade-frontend', enabled: true },
          { name: 'settings-cascade-backend', enabled: true },
        ],
        'windsurf.agents': [
          { name: 'settings-agent-frontend' },
          { name: 'settings-agent-backend' },
        ],
      })
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(6);
    expect(new Set(result.map((a) => a.id)).size).toBe(6);
  });

  it('should include source path for traceability', async () => {
    const cascadesDir = join(testDir, 'cascades');
    await mkdir(cascadesDir, { recursive: true });

    await writeFile(
      join(cascadesDir, 'traceable.json'),
      JSON.stringify({ name: 'Traceable', cascade: 'test' })
    );

    const result = await scanner.scan();

    expect(result).toHaveLength(1);
    expect(result[0].sourcePath).toContain('cascades');
    expect(result[0].sourcePath).toContain('traceable.json');
    expect(result[0].sourcePath).toContain(testDir);
  });

  it('should skip disabled cascades in settings', async () => {
    const userDir = join(testDir, 'User');
    await mkdir(userDir, { recursive: true });

    const settings = {
      'windsurf.cascades': [
        {
          name: 'Enabled Cascade',
          enabled: true,
        },
        {
          name: 'Disabled Cascade',
          enabled: false,
        },
        {
          name: 'Default Cascade',
          // No enabled field = enabled by default
        },
      ],
    };

    await writeFile(join(userDir, 'settings.json'), JSON.stringify(settings, null, 2));

    const result = await scanner.scan();

    expect(result).toHaveLength(2);
    expect(result.find((a) => a.name === 'Enabled Cascade')).toBeDefined();
    expect(result.find((a) => a.name === 'Default Cascade')).toBeDefined();
    expect(result.find((a) => a.name === 'Disabled Cascade')).toBeUndefined();
  });
});
