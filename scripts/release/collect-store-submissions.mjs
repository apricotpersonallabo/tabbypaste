import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const storesByJob = {
  'Submit to Chrome Web Store': 'chrome',
  'Submit to Microsoft Edge Add-ons': 'edge',
  'Submit to Firefox Add-ons': 'firefox'
};
const stores = ['chrome', 'edge', 'firefox'];

export const verifiedVersion = logs => {
  const versions = [...logs.matchAll(/\tVerify existing package\t[^\n]*\sRELEASE_TAG: (v[0-9]+(?:\.[0-9]+){0,3})\s*$/gm)];
  return versions.length === 1 ? versions[0][1] : undefined;
};

export const collectSubmissions = async ({ sourceJobs, retryRuns, jobsForRun, logsForJob, tag, warn = console.warn }) => {
  const succeeded = new Set(sourceJobs.filter(job => job.conclusion === 'success')
    .map(job => storesByJob[job.name]).filter(Boolean));
  for (const run of retryRuns) {
    if (stores.every(store => succeeded.has(store))) break;
    for (const job of await jobsForRun(run.id)) {
      const store = /^Submit to (chrome|edge|firefox)$/.exec(job.name)?.[1];
      if (!store || succeeded.has(store) || job.conclusion !== 'success') continue;
      let logs;
      try {
        logs = await logsForJob(run.id, job.id);
      } catch {
        warn(`Cannot read submission logs for job ${job.id}; skipping unverified result.`);
        continue;
      }
      if (verifiedVersion(logs) === tag) succeeded.add(store);
    }
  }
  return stores.filter(store => succeeded.has(store));
};

const gh = args => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const pages = (endpoint, key) => JSON.parse(gh(['api', '--paginate', '--slurp', endpoint]))
  .flatMap(page => page[key]);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repo, SOURCE_RUN_ID: source, RELEASE_TAG: tag, GITHUB_OUTPUT: output } = process.env;
  if (!repo || !source || !tag || !output) throw new Error('Missing release collection environment.');
  const jobsForRun = async id => pages(`repos/${repo}/actions/runs/${id}/jobs?filter=all&per_page=100`, 'jobs');
  const succeeded = await collectSubmissions({
    sourceJobs: await jobsForRun(source),
    retryRuns: pages(`repos/${repo}/actions/workflows/resubmit-stores.yml/runs?event=workflow_dispatch&per_page=100`, 'workflow_runs'),
    jobsForRun,
    logsForJob: async (run, job) => gh(['run', 'view', String(run), '--repo', repo, '--job', String(job), '--log']),
    tag
  });
  console.log(`Successful submissions for ${tag}: ${succeeded.join(', ') || 'none'}`);
  appendFileSync(output, `complete=${succeeded.length === stores.length}\n`);
}
