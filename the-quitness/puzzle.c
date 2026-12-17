#ifdef PZ_NATIVE
#include <string.h>
#include <stdlib.h>
#include <math.h>
#else
#include "../engine/code/qcommon/q_shared.h"
#endif
#include "puzzle.h"

#define NODE(p,x,y)	((y)*((p)->w+1)+(x))

/* ---------- parsing ---------- */

static int ReadLine( const char **text, char *out, int size ) {
	const char *s = *text;
	int n = 0;
	if ( !*s ) return 0;
	while ( *s && *s != '\n' ) {
		if ( n < size-1 && *s != '\r' ) out[n++] = *s;
		s++;
	}
	if ( *s ) s++;
	out[n] = 0;
	*text = s;
	return 1;
}

static const char *Word( const char *s, char *out, int size ) {
	int n = 0;
	while ( *s == ' ' || *s == '\t' ) s++;
	while ( *s && *s != ' ' && *s != '\t' ) {
		if ( n < size-1 ) out[n++] = *s;
		s++;
	}
	out[n] = 0;
	return s;
}

static int EdgeFor( char c ) {
	if ( c == '-' || c == '|' ) return EDGE_OPEN;
	if ( c == '*' ) return EDGE_HEX;
	if ( c == '/' ) return EDGE_GAP;
	return EDGE_NONE;
}

int PZ_Parse( const char **text, puzzle_t *p ) {
	char line[128], word[32];
	const char *s;
	int row, col, rows, len, x, y, e;

	memset( p, 0, sizeof( *p ) );
	p->color[0] = p->color[1] = p->color[2] = 0.5f;
	for ( ;; ) {
		if ( !ReadLine( text, line, sizeof( line ) ) ) return p->id[0] ? -1 : 0;
		s = Word( line, word, sizeof( word ) );
		if ( !word[0] || word[0] == '#' ) continue;
		if ( !strcmp( word, "panel" ) ) {
			Word( s, p->id, sizeof( p->id ) );
		} else if ( !strcmp( word, "needs" ) ) {
			s = Word( s, p->needs[0], sizeof( p->needs[0] ) );
			Word( s, p->needs[1], sizeof( p->needs[1] ) );
		} else if ( !strcmp( word, "color" ) ) {
			for ( x = 0 ; x < 3 ; x++ ) {
				s = Word( s, word, sizeof( word ) );
				p->color[x] = atoi( word ) / 255.0f;
			}
		} else if ( !strcmp( word, "grid" ) ) {
			s = Word( s, word, sizeof( word ) );
			p->w = atoi( word );
			Word( s, word, sizeof( word ) );
			p->h = atoi( word );
			break;
		} else return -1;
	}
	if ( p->w < 1 || p->h < 1 || p->w > PZ_CELLS || p->h > PZ_CELLS ) return -1;

	rows = p->h*2+1;
	for ( row = 0 ; row < rows ; row++ ) {
		if ( !ReadLine( text, line, sizeof( line ) ) ) return -1;
		len = strlen( line );
		y = p->h - row/2;
		for ( col = 0 ; col < p->w*2+1 && col < len ; col++ ) {
			char c = line[col];
			x = col/2;
			if ( !(row&1) && !(col&1) ) {
				if ( c == 'S' ) p->start[NODE(p,x,y)] = 1;
				else if ( c == '*' ) p->hex[NODE(p,x,y)] = 1;
				else if ( c == 'E' ) {
					if ( p->numEnds == PZ_ENDS ) return -1;
					e = p->numEnds++;
					p->endAt[e] = NODE(p,x,y);
					if ( y == p->h ) p->endDy[e] = 1;
					else if ( y == 0 ) p->endDy[e] = -1;
					else if ( x == p->w ) p->endDx[e] = 1;
					else if ( x == 0 ) p->endDx[e] = -1;
					else return -1;
				}
			} else if ( !(row&1) ) {
				p->right[NODE(p,x,y)] = EdgeFor( c );
			} else if ( !(col&1) ) {
				p->up[NODE(p,x,y-1)] = EdgeFor( c );
			} else {
				p->cell[(y-1)*p->w+x] = c == 'W' ? CELL_WHITE : c == 'B' ? CELL_BLACK : CELL_EMPTY;
			}
		}
	}
	return p->numEnds ? 1 : -1;
}

/* ---------- geometry ---------- */

int PZ_Neighbor( const puzzle_t *p, int node, int dx, int dy, int *edge ) {
	int x, y, i;

	*edge = EDGE_OPEN;
	if ( node >= PZ_NODES ) {
		i = node - PZ_NODES;
		return ( dx == -p->endDx[i] && dy == -p->endDy[i] ) ? p->endAt[i] : -1;
	}
	for ( i = 0 ; i < p->numEnds ; i++ )
		if ( p->endAt[i] == node && p->endDx[i] == dx && p->endDy[i] == dy ) return PZ_NODES+i;
	x = node % (p->w+1);
	y = node / (p->w+1);
	if ( x+dx < 0 || x+dx > p->w || y+dy < 0 || y+dy > p->h ) return -1;
	if ( dx ) *edge = p->right[NODE(p, dx > 0 ? x : x-1, y)];
	else *edge = p->up[NODE(p, x, dy > 0 ? y : y-1)];
	return *edge == EDGE_NONE ? -1 : NODE(p,x+dx,y+dy);
}

void PZ_NodePos( const puzzle_t *p, int node, float *x, float *y ) {
	int i = node - PZ_NODES;
	if ( i >= 0 ) node = p->endAt[i];
	*x = node % (p->w+1);
	*y = node / (p->w+1);
	if ( i >= 0 ) {
		*x += p->endDx[i]*PZ_ENDLEN;
		*y += p->endDy[i]*PZ_ENDLEN;
	}
}

/* ---------- tracing ---------- */

static float Abs( float f ) { return f < 0 ? -f : f; }
static int Sign( float f ) { return f < 0 ? -1 : f > 0 ? 1 : 0; }

static int Visited( const trace_path_t *tr, int node ) {
	int i;
	for ( i = 0 ; i < tr->n ; i++ ) if ( tr->node[i] == node ) return 1;
	return 0;
}

void PZ_Begin( trace_path_t *tr, int start ) {
	memset( tr, 0, sizeof( *tr ) );
	tr->node[0] = start;
	tr->n = 1;
	tr->to = -1;
}

int PZ_AtEnd( const trace_path_t *tr ) {
	return ( tr->to < 0 && tr->node[tr->n-1] >= PZ_NODES ) || ( tr->to >= PZ_NODES && tr->t > 0.5f );
}

/* Leave the current node in a direction. Returns 0 if there is nothing that way. */
static int Depart( const puzzle_t *p, trace_path_t *tr, int dx, int dy ) {
	int cur = tr->node[tr->n-1], edge, to;

	if ( !dx && !dy ) return 0;
	to = PZ_Neighbor( p, cur, dx, dy, &edge );
	if ( to < 0 ) return 0;
	if ( tr->n > 1 && to == tr->node[tr->n-2] ) {	/* retreat along our own line */
		tr->n--;
		tr->to = cur;
		tr->t = 1;
	} else {
		tr->to = to;
		tr->t = 0;
	}
	return 1;
}

void PZ_Move( const puzzle_t *p, trace_path_t *tr, float dx, float dy ) {
	int guard, cur, edge, sx, sy, horizontal, node;
	float fx, fy, tx, ty, len, along, across, limit, nt, step;

	for ( guard = 0 ; guard < 32 && Abs( dx )+Abs( dy ) > 0.0001f ; guard++ ) {
		if ( tr->to < 0 ) {
			horizontal = Abs( dx ) > Abs( dy );
			if ( Depart( p, tr, horizontal ? Sign( dx ) : 0, horizontal ? 0 : Sign( dy ) ) ) {
				/* ok */
			} else if ( horizontal ) {
				if ( Abs( dy ) < 0.4f*Abs( dx ) || !Depart( p, tr, 0, Sign( dy ) ) ) return;
				dx = 0;
			} else {
				if ( Abs( dx ) < 0.4f*Abs( dy ) || !Depart( p, tr, Sign( dx ), 0 ) ) return;
				dy = 0;
			}
		}
		cur = tr->node[tr->n-1];
		PZ_NodePos( p, cur, &fx, &fy );
		PZ_NodePos( p, tr->to, &tx, &ty );
		sx = Sign( tx-fx );
		sy = Sign( ty-fy );
		len = Abs( tx-fx )+Abs( ty-fy );
		along = dx*sx+dy*sy;
		across = sx ? dy : dx;

		PZ_Neighbor( p, cur, sx, sy, &edge );
		limit = edge == EDGE_GAP ? 0.36f : Visited( tr, tr->to ) ? 0.72f : 1.0f;

		if ( Abs( across ) > Abs( along ) ) {
			/* pushing sideways: slide to the nearer corner if there is a way out over there */
			node = tr->t > 0.5f ? tr->to : cur;
			if ( ( node == cur || limit == 1.0f )
				&& PZ_Neighbor( p, node, sx ? 0 : Sign( dx ), sx ? Sign( dy ) : 0, &edge ) >= 0 ) {
				step = ( node == cur ? tr->t : 1-tr->t )*len;
				if ( Abs( across ) < step ) {
					tr->t += ( node == cur ? -1 : 1 )*Abs( across )/len;
					return;
				}
				across -= Sign( across )*step;
				if ( node != cur ) tr->node[tr->n++] = node;
				tr->to = -1;
				tr->t = 0;
				dx = sx ? 0 : across;
				dy = sx ? across : 0;
				continue;
			}
			if ( sx ) dy = 0; else dx = 0;
			if ( along == 0 ) return;
		}

		nt = tr->t + along/len;
		if ( nt >= limit ) {
			if ( limit < 1 ) { tr->t = limit; return; }
			tr->node[tr->n++] = tr->to;
			tr->to = -1;
			tr->t = 0;
			along = (nt-1)*len;
		} else if ( nt <= 0 ) {
			tr->to = -1;
			tr->t = 0;
			along = nt*len;
		} else {
			tr->t = nt;
			return;
		}
		if ( sx ) dx = along*sx; else dy = along*sy;
	}
}

/* ---------- rules ---------- */

int PZ_Check( const puzzle_t *p, const int *path, int n, pz_errors_t *err ) {
	int onNode[PZ_NODES], onRight[PZ_NODES], onUp[PZ_NODES];
	int region[PZ_CELLS*PZ_CELLS], stack[PZ_CELLS*PZ_CELLS];
	int i, a, b, x, y, c, sp, cells, white, black, ok = 1, regions = 0;

	memset( err, 0, sizeof( *err ) );
	memset( onNode, 0, sizeof( onNode ) );
	memset( onRight, 0, sizeof( onRight ) );
	memset( onUp, 0, sizeof( onUp ) );
	if ( n < 2 || path[n-1] < PZ_NODES || path[0] >= PZ_NODES || !p->start[path[0]] ) return 0;
	for ( i = 1 ; i < n-1 ; i++ ) if ( path[i] < 0 || path[i] >= PZ_NODES ) return 0;	/* damaged save */

	for ( i = 0 ; i < n-1 ; i++ ) {
		a = path[i];
		b = path[i+1];
		onNode[a] = 1;
		if ( b >= PZ_NODES ) break;
		if ( b == a+1 ) onRight[a] = 1;
		else if ( b == a-1 ) onRight[b] = 1;
		else if ( b > a ) onUp[a] = 1;
		else onUp[b] = 1;
	}

	/* every hexagon must be covered */
	for ( i = 0 ; i < (p->w+1)*(p->h+1) ; i++ ) {
		if ( p->hex[i] && !onNode[i] ) err->hexNode[i] = 1, ok = 0;
		if ( p->right[i] == EDGE_HEX && !onRight[i] ) err->hexRight[i] = 1, ok = 0;
		if ( p->up[i] == EDGE_HEX && !onUp[i] ) err->hexUp[i] = 1, ok = 0;
	}

	/* the line must separate white squares from black ones */
	cells = p->w*p->h;
	for ( i = 0 ; i < cells ; i++ ) region[i] = 0;
	for ( i = 0 ; i < cells ; i++ ) {
		if ( region[i] ) continue;
		regions++;
		white = black = 0;
		sp = 0;
		stack[sp++] = i;
		region[i] = regions;
		while ( sp ) {
			c = stack[--sp];
			x = c % p->w;
			y = c / p->w;
			if ( p->cell[c] == CELL_WHITE ) white++;
			if ( p->cell[c] == CELL_BLACK ) black++;
#define VISIT(k) if ( !region[k] ) { region[k] = regions; stack[sp++] = k; }
			if ( x > 0 && !onUp[NODE(p,x,y)] ) VISIT( c-1 )
			if ( x < p->w-1 && !onUp[NODE(p,x+1,y)] ) VISIT( c+1 )
			if ( y > 0 && !onRight[NODE(p,x,y)] ) VISIT( c-p->w )
			if ( y < p->h-1 && !onRight[NODE(p,x,y+1)] ) VISIT( c+p->w )
		}
		if ( white && black ) {
			ok = 0;
			for ( c = 0 ; c < cells ; c++ )		/* blame the minority colour */
				if ( region[c] == regions && p->cell[c] == ( white <= black ? CELL_WHITE : CELL_BLACK ) )
					err->cell[c] = 1;
		}
	}
	return ok;
}
