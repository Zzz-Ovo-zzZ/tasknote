#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = {
  package: path.join(root, 'package.json'),
  app: path.join(root, 'app.json'),
  lock: path.join(root, 'package-lock.json'),
};
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function parseVersion(version) {
  const match = SEMVER.exec(version);
  if (!match) throw new Error(`版本号必须是 X.Y.Z 格式：${version}`);
  const parts = match.slice(1).map(Number);
  if (parts[1] >= 100 || parts[2] >= 100) {
    throw new Error('次版本号和补丁号必须小于 100');
  }
  return parts;
}

function versionCodeOf(version) {
  const [major, minor, patch] = parseVersion(version);
  return major * 10000 + minor * 100 + patch;
}

function check() {
  const pkg = readJson(paths.package);
  const app = readJson(paths.app);
  const lock = readJson(paths.lock);
  const expectedCode = versionCodeOf(pkg.version);
  const issues = [];
  if (app.expo?.version !== pkg.version) {
    issues.push(`app.json version=${app.expo?.version}，package.json version=${pkg.version}`);
  }
  if (app.expo?.android?.versionCode !== expectedCode) {
    issues.push(`app.json android.versionCode=${app.expo?.android?.versionCode}，应为 ${expectedCode}`);
  }
  if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) {
    issues.push(`package-lock.json version=${lock.version}，package.json version=${pkg.version}`);
  }
  if (issues.length) {
    console.error(issues.join('\n'));
    process.exit(1);
  }
  console.log(`tasknote ${pkg.version} (versionCode ${expectedCode})`);
}

function set(version) {
  const code = versionCodeOf(version);
  const pkg = readJson(paths.package);
  const app = readJson(paths.app);
  const lock = readJson(paths.lock);
  pkg.version = version;
  app.expo.version = version;
  app.expo.android = { ...app.expo.android, versionCode: code };
  lock.version = version;
  if (lock.packages?.['']) lock.packages[''].version = version;
  writeJson(paths.package, pkg);
  writeJson(paths.app, app);
  writeJson(paths.lock, lock);
  console.log(`版本已设为 ${version}（versionCode ${code}）；请同步更新 CHANGELOG 并提交。`);
}

const command = process.argv[2];
try {
  if (command === 'set') {
    set(process.argv[3] ?? '');
  } else if (command === 'check') {
    check();
  } else {
    console.error('用法：node scripts/version.mjs set <X.Y.Z> | check');
    process.exit(2);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
