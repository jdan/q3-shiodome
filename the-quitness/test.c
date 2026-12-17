/* Brute-forces every panel with the game's own rules, then replays a solution as mouse movement. */
#define PZ_NATIVE
#include <stdio.h>
#include "puzzle.c"

static puzzle_t p;
static int path[PZ_PATH], used[PZ_NODES+PZ_ENDS], best[PZ_PATH], bestN;
static long paths, solutions;
static const int D[4][2] = { {1,0},{0,1},{-1,0},{0,-1} };

static void Walk( int n ) {
	pz_errors_t err;
	int i, e, to;
	if ( path[n-1] >= PZ_NODES ) {
		paths++;
		if ( PZ_Check( &p, path, n, &err ) ) {
			if ( !solutions++ || n < bestN ) { memcpy( best, path, sizeof( path ) ); bestN = n; }
		}
		return;
	}
	for ( i = 0 ; i < 4 ; i++ ) {
		to = PZ_Neighbor( &p, path[n-1], D[i][0], D[i][1], &e );
		if ( to < 0 || e == EDGE_GAP || used[to] ) continue;
		used[to] = 1; path[n] = to;
		Walk( n+1 );
		used[to] = 0;
	}
}

static int Replay( float jitter ) {
	trace_path_t tr;
	float x0, y0, x1, y1, dx, dy;
	int i, k, pass;
	PZ_Begin( &tr, best[0] );
	for ( pass = 0 ; pass < 2 ; pass++ ) {		/* forwards, back to the start, forwards again */
		for ( i = 1 ; i < bestN ; i++ ) {
			PZ_NodePos( &p, best[i-1], &x0, &y0 ); PZ_NodePos( &p, best[i], &x1, &y1 );
			dx = (x1-x0)/20; dy = (y1-y0)/20;
			for ( k = 0 ; k < 20 ; k++ ) PZ_Move( &p, &tr, dx + (dx?0:jitter*(k&1?1:-1)), dy + (dy?0:jitter*(k&1?1:-1)) );
		}
		if ( !PZ_AtEnd( &tr ) ) return 0;
		if ( pass ) break;
		for ( i = bestN-1 ; i > 0 ; i-- ) {
			PZ_NodePos( &p, best[i], &x0, &y0 ); PZ_NodePos( &p, best[i-1], &x1, &y1 );
			for ( k = 0 ; k < 20 ; k++ ) PZ_Move( &p, &tr, (x1-x0)/20, (y1-y0)/20 );
		}
		if ( tr.n > 2 ) return 0;
	}
	return 1;
}

int main( int argc, char **argv ) {
	static char buf[65536];
	const char *s = buf;
	int r, i, bad = 0, count = 0;
	FILE *f = fopen( argv[1], "rb" );
	if ( !f ) return 2;
	buf[fread( buf, 1, sizeof( buf )-1, f )] = 0;
	while ( ( r = PZ_Parse( &s, &p ) ) == 1 ) {
		paths = solutions = 0;
		for ( i = 0 ; i < PZ_NODES ; i++ ) if ( p.start[i] ) {
			memset( used, 0, sizeof( used ) ); used[i] = 1; path[0] = i; Walk( 1 );
		}
		i = solutions && Replay( 0 ) && Replay( 0.01f );
		printf( "%-10s %dx%d  %7ld routes  %6ld solutions  shortest %2d  trace %s", p.id, p.w, p.h, paths, solutions, bestN, i ? "ok" : "FAIL" );
		if ( argc > 2 && solutions ) {		/* any second argument: spoil the answers */
			float x0, y0, x1, y1;
			printf( "  " );
			for ( r = 1 ; r < bestN ; r++ ) {
				PZ_NodePos( &p, best[r-1], &x0, &y0 ); PZ_NodePos( &p, best[r], &x1, &y1 );
				putchar( x1 > x0 ? 'R' : x1 < x0 ? 'L' : y1 > y0 ? 'U' : 'D' );
			}
		}
		putchar( '\n' );
		if ( !i ) bad++;
		count++;
	}
	if ( r < 0 ) { printf( "malformed panel '%s'\n", p.id ); return 1; }
	printf( "%d panels, %d bad\n", count, bad );
	return bad != 0;
}
