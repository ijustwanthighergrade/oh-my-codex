'use strict';
// Where oh-my-status keeps its files. Read the environment on every call (not
// at load time) so tests and long-lived servers see changes.
//
//   CODEX_HOME = env CODEX_HOME, else %USERPROFILE%\.codex
//   OMX_HOME   = env OMX_HOME,   else <CODEX_HOME>\oh-my-codex
//   status.conf = <OMX_HOME>\status.conf
//   heartbeat   = <OMX_HOME>\state\heartbeat-<plugin>.json
const os = require('os');
const path = require('path');

function userHome() {
  return process.env.USERPROFILE || process.env.HOME || os.homedir();
}

function codexHome() {
  return process.env.CODEX_HOME || path.join(userHome(), '.codex');
}

function omxHome() {
  return process.env.OMX_HOME || path.join(codexHome(), 'oh-my-codex');
}

function stateDir() {
  return path.join(omxHome(), 'state');
}

function confPath() {
  return path.join(omxHome(), 'status.conf');
}

function heartbeatPath(plugin) {
  return path.join(stateDir(), `heartbeat-${plugin}.json`);
}

function pluginCacheDir() {
  return path.join(codexHome(), 'plugins', 'cache');
}

function codexConfigPath() {
  return path.join(codexHome(), 'config.toml');
}

module.exports = { userHome, codexHome, omxHome, stateDir, confPath, heartbeatPath, pluginCacheDir, codexConfigPath };
