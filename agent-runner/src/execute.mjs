import { spawn } from 'node:child_process';
import { assessAction, reviewActions } from '../../shared/safety.mjs';
import { osPlan } from './os-plan.mjs';

/**
 * @param {any[]} actions
 * @param {{ dryRun?: boolean, platform: string, run?: typeof spawnRun }} options
 */
export async function executePlan(actions, options) {
  const review = reviewActions(actions);
  if (!review.ok) {
    return [{ status: 'blocked', reason: review.reason, action: null }];
  }
  /** @type {any[]} */
  const results = [];
  for (const action of actions) {
    const safety = assessAction(action);
    if (!safety.ok) {
      results.push({ status: 'blocked', reason: safety.reason, action });
      continue;
    }
    if (action.type === 'click' && action.target && (typeof action.x !== 'number' || typeof action.y !== 'number')) {
      results.push({
        status: 'blocked',
        reason: 'Named clicks need an accessibility tree. Use coordinates on a real machine, or run this step in Sandbox Demo.',
        action,
      });
      continue;
    }
    const plan = osPlan(action, options.platform);
    if (!plan) {
      results.push({ status: 'blocked', reason: 'No OS plan for that action', action });
      continue;
    }
    if (options.dryRun) {
      results.push({ status: 'dry-run', plan, action });
      continue;
    }
    if (plan.waitMs) {
      await sleep(plan.waitMs);
      results.push({ status: 'done', plan, action });
      continue;
    }
    /** @type {any[]} */
    const outputs = [];
    let failed = null;
    for (const step of plan.steps) {
      const output = await (options.run || spawnRun)(step);
      outputs.push(output);
      if (output.code !== 0) {
        failed = output;
        break;
      }
    }
    if (failed) {
      results.push({
        status: 'error',
        reason: failed.stderr || `Command exited ${failed.code}`,
        plan,
        output: failed,
        action,
      });
    } else {
      results.push({ status: 'done', plan, output: outputs.at(-1) || null, action });
    }
  }
  return results;
}

/**
 * @param {{ file: string, args: string[] }} step
 */
export function spawnRun(step) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const child = spawn(step.file, step.args, { windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
    }, 15000);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    child.stdout?.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      finish({ code: 127, stdout, stderr: error.message });
    });
    child.on('close', (code) => {
      finish({ code: code ?? 1, stdout: stdout.slice(0, 2000), stderr: stderr.slice(0, 2000) });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
