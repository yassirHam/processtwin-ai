import { simulation } from "./storyData.json";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function smooth(v: number) {
  const f = clamp(v);
  return f * f * (3 - 2 * f);
}

// Duration is encoded by the length of each rail. The flowing sheets illustrate
// work passing through a gate. Their spacing does not encode order volume.
export function drawTwin(c: CanvasRenderingContext2D, t: number): void {
  const { baseline, combined } = simulation;
  const x0 = 141, px = 24;
  const drain = smooth((t - .22) / .5);
  const changeColor = "#7bf4ff", original = "#bf9aff";
  const ink = "#f6f2ff";
  c.save();

  function label(x: number, y: number, text: string, size: number, color = ink,
                 align: CanvasTextAlign = "left", mono = false) {
    c.fillStyle = color;
    c.font = mono ? size+'px "JetBrains Mono", monospace' : '500 '+size+'px "DM Sans", sans-serif';
    c.textAlign = align;
    c.fillText(text, x, y);
  }
  function line(x: number, y: number, dx: number, dy: number, color: string, weight = 2) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx, y + dy);
    c.lineWidth = weight;
    c.strokeStyle = color;
    c.stroke();
  }
  function light(x: number, y: number, r: number, color: string) {
    const glow = c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0, color+"8a");
    glow.addColorStop(1, color+"00");
    c.fillStyle = glow;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function sheet(x: number, y: number, color: string, strength: number) {
    c.save();
    c.globalAlpha = strength;
    c.transform(.68,.36,0,1,x,y);
    const face = c.createLinearGradient(-38,-50,38,50);
    face.addColorStop(0,color+"d5");
    face.addColorStop(.48,color+"47");
    face.addColorStop(1,"#140d56dd");
    c.fillStyle = face;
    c.fillRect(-39,-48,78,96);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.strokeRect(-39,-48,78,96);
    line(-39,-48,78,0,"#ffffffcf",3);
    line(-39,-48,0,96,"#ffffffca",3);
    line(-26,-31,21,0,ink,6);
    for (let j=0; j<3; j++) line(-26,-8+j*13,j===2?30:52,0,"#ffffffa1",2.4);
    c.restore();
  }

  label(90,115,"Average wait for approval",51);
  label(1446,111,"Simulated orders",30,original,"right",true);
  for (let h=0;h<=45;h+=5) {
    const x=x0+h*px;
    line(x,243,0,501,"#c7acff16");
    line(x,727,0,16,"#dfd6ff9e");
    label(x,786,h+" h",29,"#e1d9ff","center",true);
  }
  for (const changed of [false,true]) {
    const y = changed ? 595 : 332;
    const color = changed ? changeColor : original;
    const length = px * (changed ? baseline+(combined-baseline)*drain : baseline);
    const tip = x0+length;
    label(92,y-104,changed?"Combined changes":"Current rules",36,color);
    // Equal initial speed. Once the new rules apply the second gate clears
    // work faster, leaving the rear edge of the queue closer to the gate.
    const travel = t*181 + (changed ? (baseline-combined)*px*drain : 0);
    const pulse = (.5+.5*Math.cos(travel*Math.PI/23));
    line(x0,y+76,45*px,0,"#d6cfff47");
    for (const dy of [-43,-17,17,43]) line(x0,y+dy,length,0,color+"51",1);
    light(x0,y,97+pulse*26,color);
    line(x0-21,y-78,42,23,color,4);
    line(x0+21,y-55,0,138,color,4);
    for (let offset=length-((length+travel)%46); offset>0; offset-=46) {
      const fade=smooth(offset/45)*smooth((length-offset)/32);
      sheet(x0+offset,y,color,fade);
    }
    // Near face of the scanning gate.
    line(x0-21,y-78,0,138,ink,4);
    line(x0-21,y+60,42,23,color,4);
    line(x0-21,y-73+124*(travel/92%1),42,23,"#ffffffcf",3);
    line(x0,y+76,length,0,color,5);
    light(tip,y+76,52,color);
    c.fillStyle=ink;
    c.beginPath(); c.arc(tip,y+76,8,0,Math.PI*2); c.fill();

    // Only display the saved endpoints, never an interpolated measurement.
    if (!changed || drain===1) {
      const value=changed?combined:baseline;
      label(tip+48,y+18,value.toFixed(1)+" h",57,ink);
    } else if (drain>0 && length<830) {
      label(tip+48,y+11,"Testing new rules",32,color);
    }
  }
  c.restore();
}
