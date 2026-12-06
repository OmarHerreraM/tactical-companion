'use strict';

// Estadísticas multiplataforma usando solo módulos de Node: CPU, RAM, disco, uptime.

const os = require('os');
const fs = require('fs');

let prevCpu = snapshotCpu();

function snapshotCpu() {
  let idle = 0;
  let total = 0;
  os.cpus().forEach(function (c) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  });
  return { idle: idle, total: total };
}

function cpuLoad() {
  const now = snapshotCpu();
  const dIdle = now.idle - prevCpu.idle;
  const dTotal = now.total - prevCpu.total;
  prevCpu = now;
  if (dTotal <= 0) return 0;
  return Math.max(0, Math.min(100, 100 * (1 - dIdle / dTotal)));
}

const diskRoot = process.platform === 'win32' ? (process.env.SystemDrive || 'C:') + '\\' : '/';

function diskUsage(cb) {
  if (typeof fs.statfs !== 'function') return cb(null);
  fs.statfs(diskRoot, function (err, s) {
    if (err) return cb(null);
    const total = s.blocks * s.bsize;
    const free = s.bavail * s.bsize;
    cb({ mount: diskRoot.replace(/\\$/, ''), total: total, used: total - free });
  });
}

const cpus = os.cpus();
const staticInfo = {
  host: os.hostname(),
  cpuModel: cpus.length ? cpus[0].model.trim().replace(/\s+/g, ' ') : 'CPU',
  cores: cpus.length,
  platform: process.platform
};

function sample(cb) {
  const total = os.totalmem();
  const load = cpuLoad();
  diskUsage(function (disk) {
    cb({
      host: staticInfo.host,
      cpu: { load: load, model: staticInfo.cpuModel, cores: staticInfo.cores },
      mem: { total: total, used: total - os.freemem() },
      disk: disk,
      uptime: os.uptime()
    });
  });
}

module.exports = { sample: sample };
