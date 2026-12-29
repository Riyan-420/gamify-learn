# Building blocks for every study guide. A topic is a list of rows; a row reads left to right, then a thin line, then the next row.
import html,re
def c(kind,h): return f'<div class="c {kind}">{h}</div>'
def row(split,*cells): return f'<div class="row {" ".join("s"+x if x.isdigit() else x for x in split.split())}">'+''.join(cells)+'</div>'
def box(head,sub,h,kind=''): return c('box '+kind,f'<h3>{head} <span class="hs">{sub}</span></h3>{h}')
def trap(h): return c('box tr',f'<h3>Common trap</h3>{h}')
def note(h): return c('box nt',f'<h3>Not on the slides</h3>{h}')
def dl(rows): return '<dl class="key">'+''.join(f'<dt><code>{a}</code></dt><dd>{b}</dd>' for a,b in rows)+'</dl>'
def func(name,sub,sig,*args,after=''): return c('box fn',f'<h3><code>{name}</code> <span class="hs">{sub}</span></h3>'+code(sig)+dl(args)+after)
def solved(q,steps,ans,extra='',after=''): return row('12',c('box ex',f'<div class="qn"><h3>Solved question</h3>{q}{extra}</div><div class="sp"><h3>Steps</h3><ol>'+''.join(f'<li>{s}</li>' for s in steps)+f'</ol><p class="ans">{ans}</p>{after}</div>'))
def given(*r): return '<dl class="key gv">'+''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a,b in r)+'</dl>'
def topic(i,nav,title,src,fig,rows,cap=''): return dict(i=i,nav=nav,title=title,src=src,fig=fig,cap=cap,body=''.join(rows))
def code(s):
    # ~text~ = highlighted, "@n" at a line start = this group belongs to step n, // comments get the topic colour
    out=''; op=False
    for ln in s.split('\n'):
        m=re.match(r'@(\d?)(.*)$',ln)
        if m:
            if op: out+='</span>'; op=False
            ln=m.group(2)
            if m.group(1): out+=f'<span class="cg" data-st="{m.group(1)}">'; op=True
        ln=html.escape(ln,quote=False); ln=re.sub(r'~(.+?)~',r'<b>\1</b>',ln)
        if ln.strip().startswith('//'): ln=f'<i>{ln}</i>'
        out+=ln+'\n'
    if op: out+='</span>'
    return '<pre tabindex="0"><code>'+out.rstrip('\n').replace('$','&#36;')+'</code></pre>'
def mcq(q,ok,opts,why,pre=''): return dict(q=q,ok=ok,opts=opts,why=why,pre=code(pre) if pre else '')
def text(head,h): return c('',f'<h3>{head}</h3>{h}')
# captions under a figure: pass one of these (or several joined) as topic(..., cap)
def slider(id,label,lo,hi,start,step=1): return f'<label class="sl"><span>{label} <output id="{id}-v">{start}</output></span><input id="{id}" type="range" min="{lo}" max="{hi}" step="{step}" value="{start}" aria-label="{label}"></label>'
def buttons(id,*labels): return f'<div class="kbtn" id="{id}">'+''.join(f'<button type="button" aria-pressed="false">{x}</button>' for x in labels)+'</div>'
def says(id): return f'<p class="live2" id="{id}" aria-live="polite"></p>'
def table(head,cols,rows,kind=''):
    "a full-width table that turns into stacked rows on a phone; cells may hold $maths$"
    return row('12',c('box tab wr '+kind,f'<h3>{head}</h3><div class="tw"><table><thead><tr>'+''.join(f'<th>{x}</th>' for x in cols)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{x}</td>' for x in r)+'</tr>' for r in rows)+'</tbody></table></div>'))
def longq(head,q,sol): return dict(head=head,q=q,sol=sol)

# ---- typeset maths (TeX between $ or $$; coloured variables: \ka gold, \kb teal, \kc orange, \kd blue) ----
def mf(what,tex,*syms,note=''):
    "formula box: the formula at its natural size, then what every symbol means"
    k='<dl class="key sy">'+''.join(f'<dt>${a}$</dt><dd>{b}</dd>' for a,b in syms)+'</dl>' if syms else ''
    return c('box fb mf',f'<h3>Formula <span class="hs">{what}</span></h3><div class="mfb"><div class="fm">$${tex}$$</div>{k}</div>'+(f'<p class="mn">{note}</p>' if note else ''))
def msolved(q,steps,ans,given_=''):
    "solved question: every step has a reason on the left and typeset working on the right"
    s=''.join(f'<li><span>{r}</span><div class="dm">$${t}$$</div></li>' for r,t in steps)
    return row('12',c('box ex mx',f'<div class="qn"><h3>Solved question</h3>{q}{given_}</div><div class="sp"><h3>Steps</h3><ol class="mst">{s}</ol><p class="ans">{ans}</p></div>'))
def mgiven(*r): return '<dl class="key gv sy">'+''.join(f'<dt>${a}$</dt><dd>{b}</dd>' for a,b in r)+'</dl>'
