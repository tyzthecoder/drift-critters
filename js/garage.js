// Pixelated rendering uses a smaller framebuffer than CSS window coordinates.
// Convert the actual showroom element to a bounded, bottom-origin viewport.
export function garageViewport(rect, cssWidth, cssHeight, w, h) {
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
  const left=clamp(Math.round(w*rect.left/cssWidth),0,w-1);
  const bottom=clamp(Math.round(h*(cssHeight-rect.bottom)/cssHeight),0,h-1);
  const right=clamp(Math.round(w*rect.right/cssWidth),left+1,w);
  const top=clamp(Math.round(h*(cssHeight-rect.top)/cssHeight),bottom+1,h);
  return {left,bottom,width:right-left,height:top-bottom};
}
export function turnStudio(studio,dt,reduced) {
  studio.hold=Math.max(0,studio.hold-dt);
  if (!studio.hold && !reduced) studio.goal+=dt*.45;
  studio.angle=reduced ? studio.goal : studio.angle+(studio.goal-studio.angle)*(1-Math.exp(-dt*7));
  studio.reveal=reduced ? 1 : Math.min(1,studio.reveal+dt*4);
  return 1-(1-studio.reveal)**3;
}
