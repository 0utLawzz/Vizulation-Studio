import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VisualizerRenderer } from '../src/services/visualizerRenderer.ts';
import { generateSyntheticTestFrame } from '../src/services/bpmTransitionMatcher.ts';
import { DEFAULT_CONFIG } from '../src/constants/presets.ts';

function stage(width, height) {
  const arcs = [];
  const stack = [];
  const ctx = {
    canvas: { width, height }, globalAlpha: 1, globalCompositeOperation:'source-over',
    strokeStyle:'', lineWidth:1,
    save() { stack.push([this.globalAlpha,this.globalCompositeOperation,this.strokeStyle,this.lineWidth]); },
    restore() { [this.globalAlpha,this.globalCompositeOperation,this.strokeStyle,this.lineWidth] = stack.pop(); },
    arc(x,y,r) {
      if (this.globalCompositeOperation === 'screen' && this.strokeStyle === '#778899') {
        arcs.push({x,y,r,alpha:this.globalAlpha});
      }
    },
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s).length * 9 }; }
  };
  return { arcs, ctx:new Proxy(ctx, { get(t,k) { return k in t ? t[k] : () => {}; } }) };
}

function simulate(enabled, w, h) {
  const renderer = new VisualizerRenderer();
  const { arcs, ctx } = stage(w,h);
  const config = structuredClone(DEFAULT_CONFIG);
  config.background.type = 'gradient';
  config.background.mediaUrl = '';
  config.centerBadge.enabled = false;
  config.centerBadge.glowColor = '#778899';
  config.layout.visualizerPos = { x:50, y:50 };
  config.runningEdgeLight.enabled = false;
  config.customOverlays = [];
  Object.assign(config.overlays, { particles:false, vhsEffect:false, filmGrain:false, lightLeak:false,
    longRangeWaves: enabled, longRangeWaveDuration:1.8, longRangeWaveReach:1, longRangeWaveIntensity:0.75 });
  for (let i=0; i<55; i++) {
    const t=i/30;
    const frame=generateSyntheticTestFrame(t, 120);
    renderer.render(ctx,w,h,config,frame.freqData,frame.timeData,frame.beatState,null,null,t,null,1/30);
  }
  return arcs;
}

test('actual shared renderer draws distant visible waves with fixed-step synthetic frames', () => {
  for (const [w,h] of [[1080,1920],[1920,1080]]) {
    const rings=simulate(true,w,h);
    assert.ok(rings.length > 0);
    const far = rings.find(r=>r.r >= Math.hypot(w/2,h/2) * .95 && r.alpha > .08);
    assert.ok(far, 'wave must reach corners while visibly bright');
    assert.equal(far.x,w/2);
    assert.equal(far.y,h/2);
  }
});
test('shared renderer does not draw long range waves in legacy presets', () => {
  assert.equal(simulate(undefined,1080,1920).length,0);
  assert.equal(simulate(false,1920,1080).length,0);
});
