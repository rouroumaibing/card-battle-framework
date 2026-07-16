import { spawnSync } from 'child_process';

const DEPS = {
  wine: {
    check: ['which', 'wine'],
    install: {
      darwin: ['brew', 'install', '--cask', 'wine-stable'],
      linux: ['sudo', 'apt-get', 'install', '-y', 'wine'],
    },
    requiredFor: ['win'],
    manualHint: {
      darwin: 'brew install --cask wine-stable',
      linux: 'sudo apt-get install -y wine',
    },
  },
  python3: {
    check: ['which', 'python3'],
    install: {
      darwin: ['brew', 'install', 'python3'],
      linux: ['sudo', 'apt-get', 'install', '-y', 'python3'],
    },
    requiredFor: ['mac', 'win'],
    manualHint: {
      darwin: 'brew install python3',
      linux: 'sudo apt-get install -y python3',
    },
  },
  Pillow: {
    check: ['python3', '-c', 'import PIL'],
    install: {
      darwin: ['pip3', 'install', 'Pillow'],
      linux: ['pip3', 'install', 'Pillow'],
    },
    requiredFor: ['mac', 'win'],
    manualHint: {
      darwin: 'pip3 install Pillow',
      linux: 'pip3 install Pillow',
    },
  },
};

function checkDep(dep) {
  const result = spawnSync(dep.check[0], dep.check.slice(1), {
    stdio: 'ignore',
    encoding: 'utf-8',
  });
  return result.status === 0;
}

function installDep(dep, platform) {
  const installCmd = dep.install[platform];
  if (!installCmd) {
    return { ok: false, error: `不支持的平台: ${platform}` };
  }

  console.log(`[deps] 安装 ${dep.name} ...`);
  const env = { ...process.env, HOMEBREW_NO_AUTO_UPDATE: '1' };
  const result = spawnSync(installCmd[0], installCmd.slice(1), {
    stdio: 'inherit',
    timeout: 300000,
    env,
  });

  if (result.status === 0) {
    return { ok: true };
  }

  const hint = dep.manualHint[platform] || '';
  const errorMsg = hint
    ? `安装失败，请手动执行: ${hint}`
    : '安装失败';
  return { ok: false, error: errorMsg };
}

export function ensureSystemDeps(platforms) {
  const missing = [];
  const installed = [];
  const errors = [];
  const currentPlatform = process.platform;

  for (const [name, dep] of Object.entries(DEPS)) {
    const depName = { ...dep, name };

    const needsDep = dep.requiredFor.some(p => platforms.includes(p));
    if (!needsDep) continue;

    if (!checkDep(dep)) {
      missing.push(name);
      const result = installDep(depName, currentPlatform);
      if (result.ok) {
        installed.push(name);
      } else {
        errors.push(`${name}: ${result.error}`);
      }
    } else {
      installed.push(name);
    }
  }

  return {
    ok: errors.length === 0,
    missing,
    installed,
    errors,
  };
}