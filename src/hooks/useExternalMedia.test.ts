import {renderHook} from '@testing-library/react';
import {describe,it,expect,vi,beforeEach} from 'vitest';
const harness=vi.hoisted(()=>({instances:[] as any[]}));
vi.mock('hls.js',()=>({default:class {static isSupported(){return true;}static Events={ERROR:'error'};loadSource=vi.fn();attachMedia=vi.fn();destroy=vi.fn();on=vi.fn();constructor(){harness.instances.push(this);}}}));
import {useExternalMedia} from './useExternalMedia';
const video=()=>({src:'',canPlayType:vi.fn(()=>''),pause:vi.fn(),removeAttribute:vi.fn(),load:vi.fn()}) as unknown as HTMLVideoElement;
beforeEach(()=>{harness.instances.length=0;});
describe('external HLS playback (mocked)',()=>{
 it('attaches HLS.js and destroys it when leaving',()=>{const el=video();const hook=renderHook(()=>useExternalMedia({current:el},'https://cdn.example.com/live.m3u8',true));expect(harness.instances[0].loadSource).toHaveBeenCalledWith('https://cdn.example.com/live.m3u8');expect(harness.instances[0].attachMedia).toHaveBeenCalledWith(el);hook.unmount();expect(harness.instances[0].destroy).toHaveBeenCalled();expect(el.pause).toHaveBeenCalled();});
 it('uses native HLS when the browser supports it',()=>{const el=video();vi.mocked(el.canPlayType).mockReturnValue('probably');const hook=renderHook(()=>useExternalMedia({current:el},'https://cdn.example.com/live.m3u8',true));expect(harness.instances).toHaveLength(0);expect(el.src).toBe('https://cdn.example.com/live.m3u8');hook.unmount();});
 it('shows an error instead of loading a provider watch page',()=>{const hook=renderHook(()=>useExternalMedia({current:video()},'https://youtube.com/watch?v=x',true));expect(hook.result.current).toContain('watch page');expect(harness.instances).toHaveLength(0);hook.unmount();});
});
