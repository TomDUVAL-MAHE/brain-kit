// Shared by the brain scripts that run on a schedule. Like them, it imports nothing from the kit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function xmlEscape(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function currentWindowsUser() {
  const result = spawnSync('whoami', [], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
  const fromWhoami = (result.stdout || '').trim();
  if (result.status === 0 && fromWhoami) return fromWhoami;
  const { USERDOMAIN: domain, USERNAME: name } = process.env;
  return name ? (domain ? `${domain}\\${name}` : name) : null;
}

// Triggers: { daily: 'HH:MM', startDate: 'YYYY-MM-DD' } and/or { logonUser: 'DOMAIN\\name' }.
// The task starts conhost in headless mode, which runs Node without opening any window.
// It needs no administrator right and no script host (VBScript is being retired from Windows).
export function windowsTaskXml({ description, nodePath, script, args = [], workingDir, daily = null, startDate = null, logonUser = null }) {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  const conhost = path.win32.join(systemRoot, 'System32', 'conhost.exe');
  const commandLine = ['--headless', `"${nodePath}"`, `"${script}"`, ...args].join(' ');
  const triggers = [];
  if (daily) {
    triggers.push(
      '    <CalendarTrigger>',
      `      <StartBoundary>${startDate}T${daily}:00</StartBoundary>`,
      '      <Enabled>true</Enabled>',
      '      <ScheduleByDay>',
      '        <DaysInterval>1</DaysInterval>',
      '      </ScheduleByDay>',
      '    </CalendarTrigger>',
    );
  }
  if (logonUser) {
    // Without UserId the trigger means "any user logs on", which only an administrator may register.
    triggers.push('    <LogonTrigger>', '      <Enabled>true</Enabled>', '      <Delay>PT2M</Delay>', `      <UserId>${xmlEscape(logonUser)}</UserId>`, '    </LogonTrigger>');
  }
  return [
    '<?xml version="1.0" encoding="UTF-16"?>',
    '<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">',
    '  <RegistrationInfo>',
    `    <Description>${xmlEscape(description)}</Description>`,
    '  </RegistrationInfo>',
    '  <Triggers>',
    ...triggers,
    '  </Triggers>',
    '  <Principals>',
    '    <Principal id="Author">',
    '      <LogonType>InteractiveToken</LogonType>',
    '      <RunLevel>LeastPrivilege</RunLevel>',
    '    </Principal>',
    '  </Principals>',
    '  <Settings>',
    '    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>',
    '    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>',
    '    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>',
    '    <StartWhenAvailable>true</StartWhenAvailable>',
    '    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>',
    '    <IdleSettings>',
    '      <StopOnIdleEnd>false</StopOnIdleEnd>',
    '      <RestartOnIdle>false</RestartOnIdle>',
    '    </IdleSettings>',
    '    <AllowStartOnDemand>true</AllowStartOnDemand>',
    '    <Enabled>true</Enabled>',
    '    <Hidden>false</Hidden>',
    '    <ExecutionTimeLimit>PT30M</ExecutionTimeLimit>',
    '    <Priority>7</Priority>',
    '  </Settings>',
    '  <Actions Context="Author">',
    '    <Exec>',
    `      <Command>${xmlEscape(conhost)}</Command>`,
    `      <Arguments>${xmlEscape(commandLine)}</Arguments>`,
    `      <WorkingDirectory>${xmlEscape(workingDir)}</WorkingDirectory>`,
    '    </Exec>',
    '  </Actions>',
    '</Task>',
    '',
  ].join('\r\n');
}

export function schtasks(args) {
  const result = spawnSync('schtasks.exe', args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  return { ok: !result.error && result.status === 0, stdout: (result.stdout || '').trim(), stderr: (result.stderr || '').trim() };
}

export function createWindowsTask(taskName, xml) {
  const xmlFile = path.join(os.tmpdir(), `${taskName}-${process.pid}.xml`);
  // schtasks reads task files as UTF-16 with a byte order mark.
  fs.writeFileSync(xmlFile, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')]));
  try {
    return schtasks(['/Create', '/TN', taskName, '/XML', xmlFile, '/F']);
  } finally {
    fs.rmSync(xmlFile, { force: true });
  }
}

export function windowsTaskExists(taskName) {
  return schtasks(['/Query', '/TN', taskName]).ok;
}

export function deleteWindowsTask(taskName) {
  if (!windowsTaskExists(taskName)) return { ok: true, removed: false };
  const deleted = schtasks(['/Delete', '/TN', taskName, '/F']);
  return { ok: deleted.ok, removed: deleted.ok, stderr: deleted.stderr || deleted.stdout };
}
