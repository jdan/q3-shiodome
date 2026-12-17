/* Line-tracing puzzles. Shared by the cgame and the native tests, so no engine calls here. */
#ifndef PUZZLE_H
#define PUZZLE_H

#define PZ_CELLS	6						/* max cells per side */
#define PZ_NODES	((PZ_CELLS+1)*(PZ_CELLS+1))
#define PZ_ENDS		4
#define PZ_PATH		(PZ_NODES+1)
#define PZ_ENDLEN	0.35f					/* length of the stub leading to an exit */

enum { EDGE_NONE, EDGE_OPEN, EDGE_HEX, EDGE_GAP };
enum { CELL_EMPTY, CELL_WHITE, CELL_BLACK };

typedef struct {
	char	id[32];
	char	needs[2][32];					/* panels that must be solved to power this one */
	float	color[3];
	int		w, h;							/* in cells; y grows upwards */
	int		start[PZ_NODES], hex[PZ_NODES];
	int		right[PZ_NODES], up[PZ_NODES];	/* EDGE_*, leaving a node to the right / upwards */
	int		cell[PZ_CELLS*PZ_CELLS];
	int		numEnds;
	int		endAt[PZ_ENDS], endDx[PZ_ENDS], endDy[PZ_ENDS];	/* end i is node PZ_NODES+i */
} puzzle_t;

typedef struct {
	int		node[PZ_PATH];					/* visited nodes, node[0] is a start */
	int		n;
	int		to;								/* node being approached, or -1 when exactly on node[n-1] */
	float	t;								/* 0..1 along that edge */
} trace_path_t;

typedef struct {							/* symbols that failed, for flashing */
	int		hexNode[PZ_NODES], hexRight[PZ_NODES], hexUp[PZ_NODES];
	int		cell[PZ_CELLS*PZ_CELLS];
} pz_errors_t;

int		PZ_Parse( const char **text, puzzle_t *p );	/* 1 = read one, 0 = end of file, -1 = malformed */
int		PZ_Neighbor( const puzzle_t *p, int node, int dx, int dy, int *edge );
void	PZ_NodePos( const puzzle_t *p, int node, float *x, float *y );
void	PZ_Begin( trace_path_t *tr, int start );
void	PZ_Move( const puzzle_t *p, trace_path_t *tr, float dx, float dy );
int		PZ_AtEnd( const trace_path_t *tr );
int		PZ_Check( const puzzle_t *p, const int *path, int n, pz_errors_t *err );	/* 1 = solved */

#endif
