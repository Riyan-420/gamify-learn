/* gamify-learn theme pack: RETRO. Pixel icons: one letter per pixel, coloured by the --p-<letter> tokens in theme.css. */
(function(){
const BM={
 heart:['.rr..rr.','rwrrrrrr','rrrrrrrr','rrrrrrrr','.rrrrrr.','..rrrr..','...rr...'],
 star:['....y....','....y....','...yyy...','yyyyyyyyy','.yyyyyyy.','..yyyyy..','..yyyyy..','.yyy.yyy.','.yy...yy.'],
 flame:['....o...','...oo...','...ooo..','..ooooo.','.ooyyooo','.oyyyyoo','.oyyyyoo','..oyyoo.','...oo...'],
 coin:['..yyyy..','.yyooyy.','yyoyyoyy','yyoyyoyy','yyoyyoyy','yyoyyoyy','.yyooyy.','..yyyy..'],
 trophy:['yyyyyyyyy','y.yyyyy.y','y.yyyyy.y','.yyyyyyy.','..yyyyy..','...yyy...','....y....','...ooo...','..ooooo..'],
 boss:['r.........r','rr.......rr','.rrrrrrrrr.','rrrwwrwwrrr','rrrwnrwnrrr','rrrrrrrrrrr','rrnnnnnnnrr','.rrwrwrwrr.','..rr...rr..'],
 hero:['..nnnn..','.nrrrrn.','nrrrrrrn','.nwnnwn.','..nrrn..','.bbbbbb.','b.bbbb.b','..b..b..','.nn..nn.'],
 book:['.bbbbbbb.','bwwwbcccb','bwwwbcccb','bwwwbcccb','bwwwbcccb','bwwwbcccb','.bbbbbbb.'],
 bolt:['...yy','..yy.','.yy..','yyyyy','..yy.','.yy..','yy...'],
 sword:['......rr','.....rrr','....rrr.','n..rrr..','nn.rr...','.nnr....','..nn....','.n.nn...'],
 skull:['.wwwww.','wwwwwww','wnwwwnw','wnwwwnw','wwwnwww','.wwwww.','.w.w.w.'],
 flag:['nrrrr','nrrrr','nrrr.','n....','n....','n....','n....']
};
const draw=rows=>px=>{const w=Math.max(...rows.map(r=>r.length));let h='';
  rows.forEach((r,y)=>[...r].forEach((c,x)=>{if(c!=='.')h+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="var(--p-'+c+')"/>'}));
  return '<svg class="ic" width="'+w*px+'" height="'+rows.length*px+'" viewBox="0 0 '+w+' '+rows.length+'" shape-rendering="crispEdges" aria-hidden="true">'+h+'</svg>'};
window.__THEME={icons:Object.fromEntries(Object.entries(BM).map(([k,v])=>[k,draw(v)])),
  palette:{conf:['red','blue','gold','card','ink'],bw:3,mw:3,lw:4,font:'monospace'}};
})();
