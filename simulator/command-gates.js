/* Pure equipment-state predicates shared with the file:// Visual Editor.
 * No routes, transport or authority: runtimes still verify live status and support. */
(() => {
  'use strict';
  const packNormal = s => s.firing===false && s.lockout!==true &&
    s.temperature==="Normal" && ["Normal","Active"].includes(s.cyclotron);
  const packTransitionReady = s => packNormal(s) &&
    (s.ramping===false || (s.ramping==null && s.mode==="Super Hero"));
  const packEraReady = s => packNormal(s) && s.ramping===false && !s.pack && !s.wandPower;
  const canChangeStream = s => s.pack===true && packNormal(s) && s.ramping===false &&
    s.cable===true && s.vgMode===true && ["Upgraded","Super Hero"].includes(s.mode);
  globalThis.ProtonLinkCommandGates=Object.freeze({
    packNormal,packTransitionReady,packEraReady,canChangeStream,COMMAND_HOLD_MS:1000,
  });
})();
