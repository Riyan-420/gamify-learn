# Example lecture for guide.py: four topics, a formula sheet, MCQs and long questions. Copy it to start a new guide.
from blocks import row, text, box, trap, note, solved, topic, code, mcq, longq, table, mf, msolved, mgiven, slider, buttons, says

NAME = 'Four Useful Formulas - Study Guide'   # file name
TITLE = 'Four useful formulas'
SUB = 'Softmax, matrix products, integrals and speedup'
FIGS = 'numbers_fig.js'

T = [
topic(1, 'Softmax', 'Softmax', 'Example topic', 'soft', [
 row('66 v',
  text('The problem', '<p>A model gives every class a <b>score</b>. Scores can be negative and add up to anything, so you cannot read them as chances.</p>'),
  text('What softmax does', '<p>It turns the scores into <b>probabilities</b>: every one is above 0 and together they add up to 1. The highest score keeps the highest probability.</p>')),
 row('75',
  mf('scores into probabilities', r'p_i=\frac{e^{z_i/\ka{\tau}}}{\displaystyle\sum_{j=1}^{K}e^{z_j/\ka{\tau}}}', (r'p_i', 'probability of class $i$'), (r'z_i', 'score of class $i$'), (r'K', 'number of classes'), (r'\ka{\tau}', 'temperature, 1 for plain softmax')),
  trap(r'<p>A high temperature makes the probabilities more <b>equal</b>. A low one makes the winner stronger.</p>')),
 msolved('<p>Three classes get these scores. Find the probabilities with temperature 1.</p>', [
  ('Raise $e$ to each score.', r'e^{2}=7.389,\quad e^{1}=2.718,\quad e^{0.1}=1.105'),
  ('Add them. This is the denominator.', r'\sum_{j=1}^{3}e^{z_j}=7.389+2.718+1.105=11.212'),
  ('Divide each one by the sum.', r'\mathbf{p}=\frac{1}{11.212}\begin{bmatrix}7.389\\2.718\\1.105\end{bmatrix}=\begin{bmatrix}0.659\\0.242\\0.099\end{bmatrix}')],
  r'$\mathbf{p}=(0.659,\;0.242,\;0.099)$', mgiven((r'\mathbf{z}', r'$\begin{bmatrix}2.0&1.0&0.1\end{bmatrix}^{\top}$'), (r'\ka{\tau}', '1'))),
], slider('tau', 'Temperature', 0.3, 4, 1, 0.1) + says('softsay')),

topic(2, 'Matrices', 'Matrix product', 'Example topic', 'mat', [
 row('66 v',
  text('Rows meet columns', r'<p>Each entry of $\mathbf{C}=\mathbf{A}\mathbf{B}$ comes from one <b>row</b> of $\mathbf{A}$ and one <b>column</b> of $\mathbf{B}$: multiply in pairs, then add.</p>'),
  text('When it exists', r'<p>The inner sizes must match. An $m\times n$ matrix times an $n\times p$ matrix gives an $m\times p$ matrix.</p>')),
 row('75',
  mf('one entry of the product', r'c_{\kc{i}\kd{j}}=\sum_{k=1}^{n}a_{\kc{i}k}\,b_{k\kd{j}}', (r'c_{\kc{i}\kd{j}}', r'entry in row $\kc{i}$, column $\kd{j}$ of $\mathbf{C}$'), (r'n', r'columns of $\mathbf{A}$, equal to rows of $\mathbf{B}$')),
  trap(r'<p>Order matters. $\mathbf{A}\mathbf{B}$ and $\mathbf{B}\mathbf{A}$ are usually different, and one of them may not exist.</p>')),
 msolved(r'<p>Multiply $\mathbf{A}$ by $\mathbf{B}$.</p>', [
  ('Check the sizes. The inner numbers match.', r'(2\times\underline{2})\,(\underline{2}\times 2)\;\Rightarrow\;\mathbf{C}\in\mathbb{R}^{2\times 2}'),
  (r'Row 1 of $\mathbf{A}$ with column 1 of $\mathbf{B}$.', r'c_{11}=\kc{1}\cdot\kd{5}+\kc{2}\cdot\kd{7}=19'),
  ('Do the same for the other three.', r'\begin{aligned}c_{12}&=1\cdot 6+2\cdot 8=22\\c_{21}&=3\cdot 5+4\cdot 7=43\\c_{22}&=3\cdot 6+4\cdot 8=50\end{aligned}')],
  r'$\mathbf{C}=\begin{bmatrix}19&22\\43&50\end{bmatrix}$', mgiven((r'\mathbf{A}', r'$\begin{bmatrix}1&2\\3&4\end{bmatrix}$'), (r'\mathbf{B}', r'$\begin{bmatrix}5&6\\7&8\end{bmatrix}$'))),
 row('84',
  box('The same thing in C', 'three nested loops', code('for (int i = 0; i < m; i++)\n  for (int j = 0; j < p; j++) {\n    c[i][j] = 0;\n    for (int k = 0; k < n; k++)\n      ~c[i][j] += a[i][k] * b[k][j];~\n  }')),
  text('Read it slowly', '<p>The two outer loops pick the entry. The inner loop walks along the row and down the column.</p>')),
], says('matsay')),

topic(3, 'Integrals', 'Area under a curve', 'Example topic', 'area', [
 row('75',
  mf('area under a curve', r'\int_{a}^{b}f(x)\,dx=\lim_{n\to\infty}\sum_{i=1}^{n}f(x_i)\,\Delta x', (r'\Delta x', r'width of one strip, $\dfrac{b-a}{n}$'), (r'f(x_i)', 'height of strip $i$')),
  text('The idea', '<p>Cut the area into thin strips, add them up, then make the strips thinner. Move the slider to see the error shrink.</p>')),
 msolved(r'<p>Find the area under $f(x)=x^2+1$ from 0 to 2.</p>', [
  ('Write the integral.', r'A=\int_{0}^{2}\left(x^2+1\right)dx'),
  ('Integrate each term.', r'A=\left[\frac{x^3}{3}+x\right]_{0}^{2}'),
  ('Put in the limits: top minus bottom.', r'A=\left(\frac{8}{3}+2\right)-0=\frac{14}{3}\approx 4.67')],
  r'$A=\dfrac{14}{3}\approx 4.67$'),
], slider('strips', 'Strips', 2, 40, 6) + says('areasay')),

topic(4, 'Speedup', 'Amdahl’s law', 'Example topic', 'amd', [
 row('66 v',
  text('The question', '<p>More workers make the parallel part faster. The <b>serial</b> part takes the same time as before.</p>'),
  text('The limit', '<p>With endless workers the parallel part takes no time at all, and the serial part is all that is left.</p>')),
 row('12', mf('speedup with p workers', r'S(\kb{p})=\frac{1}{(1-\ka{f})+\dfrac{\ka{f}}{\kb{p}}},\qquad\lim_{\kb{p}\to\infty}S(\kb{p})=\frac{1}{1-\ka{f}}', (r'\ka{f}', 'part of the program that runs in parallel'), (r'1-\ka{f}', 'part that stays serial'), (r'\kb{p}', 'number of workers'))),
 msolved('<p>90% of a program runs in parallel. Find the speedup and efficiency on 8 workers, and the highest speedup possible.</p>', [
  ('Put the numbers into the formula.', r'S(\kb{8})=\frac{1}{(1-\ka{0.9})+\dfrac{\ka{0.9}}{\kb{8}}}=\frac{1}{0.2125}=4.71'),
  ('Divide by the number of workers.', r'E=\frac{S}{\kb{p}}=\frac{4.71}{\kb{8}}=0.59'),
  ('Let the number of workers grow without limit.', r'\lim_{\kb{p}\to\infty}S(\kb{p})=\frac{1}{1-\ka{0.9}}=10')],
  r'$S=4.71$, $E=0.59$, and never more than $S=10$.', mgiven((r'\ka{f}', '0.9'), (r'\kb{p}', '8'))),
], buttons('frac', '50%', '75%', '90%', '95%') + says('amdsay')),
]

SHEET = table('Four formulas', ['You need', 'Formula', 'Example'], [
 ('Softmax', r'$\displaystyle p_i=\frac{e^{z_i}}{\sum_{j}e^{z_j}}$', r'$\displaystyle\frac{e^{2}}{e^{2}+e^{1}+e^{0.1}}=0.659$'),
 ('Matrix product', r'$\displaystyle c_{ij}=\sum_{k=1}^{n}a_{ik}b_{kj}$', r'$1\cdot 5+2\cdot 7=19$'),
 ('Area under a curve', r'$\displaystyle\int_{a}^{b}f(x)\,dx$', r'$\displaystyle\int_{0}^{2}\left(x^2+1\right)dx=\frac{14}{3}$'),
 ('Amdahl’s law', r'$\displaystyle S(p)=\frac{1}{(1-f)+f/p}$', r'$\displaystyle\frac{1}{0.1+0.9/8}=4.71$')], 'ms')

MCQS = [
mcq('You raise the softmax temperature from 1 to 4. What happens?', 2, ['The highest probability goes up', 'The probabilities no longer add up to 1', 'The probabilities become more equal', 'Nothing, because the order stays the same'],
    'Dividing by a larger number brings the scores closer together. The order does stay the same, but the values change.'),
mcq(r'$\mathbf{A}$ is $3\times 2$ and $\mathbf{B}$ is $2\times 5$. What is the size of $\mathbf{A}\mathbf{B}$?', 0, [r'$3\times 5$', r'$2\times 2$', r'$5\times 3$', 'The product does not exist'],
    r'The inner sizes (2 and 2) match and disappear. The outer ones, $3\times 5$, are left.'),
mcq('Half of a program runs in parallel. What is the highest speedup possible?', 1, ['1.5', '2', '50', 'There is no limit'],
    r'$\dfrac{1}{1-0.5}=2$. The serial half never gets faster.'),
]

LONGQ = [
longq('Find the parallel part', '<p>A program runs 4 times faster on 8 workers. Which part of it runs in parallel?</p>',
      r'<p>Start from Amdahl’s law and solve for $f$.</p>$$4=\frac{1}{(1-f)+\frac{f}{8}}\;\Rightarrow\;1-\frac{7f}{8}=\frac14\;\Rightarrow\;f=\frac{6}{7}\approx 0.857$$<p>About 86% of the program runs in parallel.</p>'),
longq('Area by hand', r'<p>Estimate the area under $f(x)=x^2+1$ from 0 to 2 with two strips. Use the height in the middle of each strip.</p>',
      r'<p>Each strip is 1 wide. The middles are 0.5 and 1.5.</p>$$A\approx 1\cdot f(0.5)+1\cdot f(1.5)=1.25+3.25=4.5$$<p>The exact area is 4.67.</p>'),
]
