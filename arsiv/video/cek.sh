cd /home/claude/film; for s in s1 s2 s3 s4 s5 s6; do python3.13 film.py $s film 1 999 >> film.log 2>&1; done; echo BITTI >> film.log
