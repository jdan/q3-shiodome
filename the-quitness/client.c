/* The Quitness: line-tracing panels, the cables between them, and saved progress. */
#include "../shared/client/cg.h"
#include "puzzle.h"

#define MAX_PANELS		48
#define MAX_CABLES		64
#define CABLE_POINTS	12
#define REACH			190			/* how close you must be to use a panel */
#define FOCUS_TIME		350
#define CABLE_TIME		1100
#define SAVE_FILE		"save.txt"
#define LINE_W			0.13f		/* line width, in cells */

typedef struct {
	puzzle_t		pz;
	qboolean		placed;			/* the map has an info_panel for it */
	vec3_t			origin, normal, right, up;
	float			size, cell;		/* world units across the board / one grid cell */
	qboolean		solved;
	trace_path_t	line;			/* the solution, or the last failed attempt while it fades */
	int				solvedTime, failTime;
	pz_errors_t		errors;
} panel_t;

typedef struct {
	int		panel, n;
	vec3_t	p[CABLE_POINTS];
	float	length;
} cable_t;

static struct {
	int				focus;			/* panel being used, or -1 */
	int				focusFrom;		/* panel the camera is easing to or from */
	float			focusAmount;	/* 0 = walking, 1 = at the panel */
	float			cx, cy;			/* cursor in grid units */
	qboolean		tracing;
	trace_path_t	trace;
	qhandle_t		cursor, flat;
	sfxHandle_t		sndStart, sndSolve, sndFail, sndCancel, sndWind;
} q;

static panel_t	panels[MAX_PANELS];
static cable_t	cables[MAX_CABLES];
static int		numPanels, numCables;
static char		fileBuf[16384];

/* ================= loading ================= */

static int FindPanel( const char *id ) {
	int i;
	for ( i = 0 ; i < numPanels ; i++ ) if ( !strcmp( panels[i].pz.id, id ) ) return i;
	return -1;
}

static void LoadPuzzles( void ) {
	const char *text = fileBuf;
	int r = 0;

	CG_LoadText( "panels.txt", fileBuf, sizeof( fileBuf ) );
	while ( numPanels < MAX_PANELS && ( r = PZ_Parse( &text, &panels[numPanels].pz ) ) == 1 ) numPanels++;
	if ( r < 0 ) Com_Error( ERR_DROP, "panels.txt: panel '%s' is malformed", panels[numPanels].pz.id );
}

void Game_Entity( const spawn_t *e ) {
	float points[CABLE_POINTS*3];
	vec3_t angles, d;
	int i, num;
	panel_t *p;
	cable_t *c;

	if ( !Spawn_Is( e, "info_panel" ) && !Spawn_Is( e, "info_cable" ) ) return;
	num = FindPanel( Spawn_String( e, "panel", "" ) );
	if ( num < 0 ) {
		Com_Printf( "map refers to unknown panel '%s'\n", Spawn_String( e, "panel", "" ) );
	} else if ( Spawn_Is( e, "info_panel" ) ) {
		p = &panels[num];
		p->placed = qtrue;
		Spawn_Vec( e, "origin", p->origin );
		VectorSet( angles, Spawn_Float( e, "pitch", 0 ), Spawn_Float( e, "angle", 0 ), 0 );
		AngleVectors( angles, p->normal, p->right, p->up );
		VectorNegate( p->right, p->right );		/* right as seen by someone facing the panel */
		p->size = Spawn_Float( e, "size", 56 );
		p->cell = p->size*0.9f/( ( p->pz.w > p->pz.h ? p->pz.w : p->pz.h )+0.9f );	/* leaves room for exits */
	} else if ( numCables < MAX_CABLES ) {
		c = &cables[numCables++];
		c->panel = num;
		c->n = Spawn_Floats( Spawn_String( e, "points", "" ), points, CABLE_POINTS*3 )/3;
		for ( i = 0 ; i < c->n ; i++ ) {
			VectorCopy( &points[i*3], c->p[i] );
			if ( !i ) continue;
			VectorSubtract( c->p[i], c->p[i-1], d );
			c->length += VectorLength( d );
		}
	}
}

/* One line per solved panel: its id, then the nodes of the solution. */
static void Save( void ) {
	fileHandle_t f;
	panel_t *p;
	int i, k;
	const char *s;

	trap_FS_FOpenFile( SAVE_FILE, &f, FS_WRITE );
	if ( !f ) return;
	for ( i = 0, p = panels ; i < numPanels ; i++, p++ ) {
		if ( !p->solved ) continue;
		trap_FS_Write( p->pz.id, strlen( p->pz.id ), f );
		for ( k = 0 ; k < p->line.n ; k++ ) {
			s = va( " %i", p->line.node[k] );
			trap_FS_Write( s, strlen( s ), f );
		}
		trap_FS_Write( "\n", 1, f );
	}
	trap_FS_FCloseFile( f );
}

static void Restore( void ) {
	char *text = fileBuf, *tok;
	pz_errors_t err;
	panel_t *p;
	int num;

	if ( !CG_LoadText( SAVE_FILE, fileBuf, sizeof( fileBuf ) ) ) return;
	for ( ;; ) {
		tok = COM_ParseExt( &text, qtrue );
		if ( !tok[0] ) break;
		num = FindPanel( tok );
		p = num < 0 ? NULL : &panels[num];
		if ( p ) PZ_Begin( &p->line, 0 ), p->line.n = 0;
		while ( ( tok = COM_ParseExt( &text, qfalse ) )[0] ) {
			num = atoi( tok );
			if ( p && p->line.n < PZ_PATH && num >= 0 && num < PZ_NODES+p->pz.numEnds ) p->line.node[p->line.n++] = num;
		}
		if ( !p ) continue;
		if ( PZ_Check( &p->pz, p->line.node, p->line.n, &err ) ) {		/* the puzzle may have been edited since */
			p->solved = qtrue;
			p->solvedTime = -100000;
			trap_SendClientCommand( va( "open %s now", p->pz.id ) );
		} else p->line.n = 0;
	}
}

void Game_Init( const char *map ) {
	memset( &q, 0, sizeof( q ) );
	memset( panels, 0, sizeof( panels ) );
	memset( cables, 0, sizeof( cables ) );
	numPanels = numCables = 0;
	q.focus = q.focusFrom = -1;
	q.flat = trap_R_RegisterShader( "panel" );
	q.cursor = trap_R_RegisterShaderNoMip( "cursor" );
	q.sndStart = trap_S_RegisterSound( "sound/start.wav", qfalse );
	q.sndSolve = trap_S_RegisterSound( "sound/solve.wav", qfalse );
	q.sndFail = trap_S_RegisterSound( "sound/fail.wav", qfalse );
	q.sndCancel = trap_S_RegisterSound( "sound/cancel.wav", qfalse );
	q.sndWind = trap_S_RegisterSound( "sound/wind.wav", qfalse );
	LoadPuzzles();
}

void Game_Start( void ) {
	int i;
	for ( i = 0 ; i < numPanels ; i++ )
		if ( !panels[i].placed ) Com_Printf( "panel '%s' is not placed in the map\n", panels[i].pz.id );
	Restore();
}

/* ================= panels ================= */

static qboolean Powered( const panel_t *p ) {
	int i, n;
	for ( i = 0 ; i < 2 ; i++ ) {
		if ( !p->pz.needs[i][0] ) continue;
		n = FindPanel( p->pz.needs[i] );
		if ( n < 0 || !panels[n].solved || cg.time < panels[n].solvedTime+CABLE_TIME ) return qfalse;
	}
	return qtrue;
}

static void PanelPoint( const panel_t *p, float x, float y, float lift, vec3_t out ) {
	VectorMA( p->origin, ( x-p->pz.w*0.5f )*p->cell, p->right, out );
	VectorMA( out, ( y-p->pz.h*0.5f )*p->cell, p->up, out );
	VectorMA( out, lift, p->normal, out );
}

static void SetColor( polyVert_t *v, const float *rgb, float a ) {
	int i;
	for ( i = 0 ; i < 3 ; i++ ) v->modulate[i] = ( rgb[i] > 1 ? 1 : rgb[i] < 0 ? 0 : rgb[i] )*255;
	v->modulate[3] = a*255;
}

static void Quad( const panel_t *p, float x0, float y0, float x1, float y1, float lift, const float *rgb, float a ) {
	polyVert_t v[4];
	int i;
	memset( v, 0, sizeof( v ) );
	PanelPoint( p, x0, y0, lift, v[0].xyz );
	PanelPoint( p, x0, y1, lift, v[1].xyz );
	PanelPoint( p, x1, y1, lift, v[2].xyz );
	PanelPoint( p, x1, y0, lift, v[3].xyz );
	for ( i = 0 ; i < 4 ; i++ ) SetColor( &v[i], rgb, a );
	trap_R_AddPolyToScene( q.flat, 4, v );
}

static void Disc( const panel_t *p, float x, float y, float r, int sides, float lift, const float *rgb, float a ) {
	polyVert_t v[16];
	int i;
	float ang;
	memset( v, 0, sizeof( v ) );
	for ( i = 0 ; i < sides ; i++ ) {
		ang = -i*2*M_PI/sides;
		PanelPoint( p, x+cos( ang )*r, y+sin( ang )*r, lift, v[i].xyz );
		SetColor( &v[i], rgb, a );
	}
	trap_R_AddPolyToScene( q.flat, sides, v );
}

/* Segments are axis-aligned, so a line is a rectangle plus a disc at each joint. */
static void Segment( const panel_t *p, float x0, float y0, float x1, float y1, float w, float lift, const float *rgb, float a ) {
	float t;
	if ( x0 > x1 ) { t = x0; x0 = x1; x1 = t; }
	if ( y0 > y1 ) { t = y0; y0 = y1; y1 = t; }
	if ( x1-x0 > y1-y0 ) Quad( p, x0, y0-w, x1, y0+w, lift, rgb, a );
	else Quad( p, x0-w, y0, x0+w, y1, lift, rgb, a );
}

static void DrawLine( const panel_t *p, const trace_path_t *tr, const float *rgb, float a ) {
	float x0, y0, x1, y1;
	int i;

	PZ_NodePos( &p->pz, tr->node[0], &x0, &y0 );
	Disc( p, x0, y0, LINE_W*2.1f, 16, 0.30f, rgb, a );
	for ( i = 1 ; i < tr->n ; i++ ) {
		PZ_NodePos( &p->pz, tr->node[i], &x1, &y1 );
		Segment( p, x0, y0, x1, y1, LINE_W, 0.30f, rgb, a );
		Disc( p, x1, y1, LINE_W, 12, 0.30f, rgb, a );
		x0 = x1; y0 = y1;
	}
	if ( tr->to >= 0 ) {
		PZ_NodePos( &p->pz, tr->to, &x1, &y1 );
		x1 = x0+( x1-x0 )*tr->t;
		y1 = y0+( y1-y0 )*tr->t;
		Segment( p, x0, y0, x1, y1, LINE_W, 0.30f, rgb, a );
		Disc( p, x1, y1, LINE_W, 12, 0.30f, rgb, a );
	}
}

/* Pale with a dark rim, so it reads against both the groove and the line. */
static void Hexagon( const panel_t *p, float x, float y, qboolean error ) {
	static const vec3_t rim = { 0.06f, 0.06f, 0.08f }, pale = { 0.96f, 0.93f, 0.84f }, red = { 0.95f, 0.15f, 0.1f };
	Disc( p, x, y, 0.125f, 6, 0.4f, rim, 1 );
	Disc( p, x, y, 0.085f, 6, 0.5f, error ? red : pale, 1 );
}

static void DrawPanel( panel_t *p, qboolean active ) {
	static const vec3_t red = { 0.95f, 0.15f, 0.1f }, black = { 0.06f, 0.06f, 0.08f }, white = { 0.97f, 0.97f, 0.95f };
	static const vec3_t lineWhite = { 1, 1, 0.97f }, gold = { 1, 0.86f, 0.35f }, off = { 0.09f, 0.1f, 0.12f };
	vec3_t bg, groove, c;
	const puzzle_t *z = &p->pz;
	float x, y, x1, y1, margin, fade, flash, glow, f;
	int i, e, dir, to, nodes = ( z->w+1 )*( z->h+1 );
	qboolean on = Powered( p );

	margin = p->size*0.5f/p->cell;
	x = z->w*0.5f;
	y = z->h*0.5f;
	if ( !on ) {
		Quad( p, x-margin, y-margin, x+margin, y+margin, 0, off, 1 );
		return;
	}

	glow = 0;
	if ( p->solved ) {
		glow = 1-( cg.time-p->solvedTime )/900.0f;
		if ( glow < 0 ) glow = 0;
	}
	for ( i = 0 ; i < 3 ; i++ ) {
		bg[i] = z->color[i]*( p->solved ? 1.12f : 1 )+glow*0.35f;
		groove[i] = z->color[i]*0.42f;
	}
	fade = 0;
	flash = 0;
	if ( p->failTime ) {
		f = ( cg.time-p->failTime )/2200.0f;
		if ( f < 1 ) {
			fade = 1-f;
			flash = ( ( cg.time-p->failTime )/220 & 1 ) ? 0 : 1;
		} else p->failTime = 0;
	}

	Quad( p, x-margin, y-margin, x+margin, y+margin, 0, bg, 1 );

	/* grooves */
	for ( i = 0 ; i < nodes ; i++ ) {
		qboolean used = qfalse;
		PZ_NodePos( z, i, &x, &y );
		for ( dir = 0 ; dir < 4 ; dir++ ) {
			to = PZ_Neighbor( z, i, dir == 0 ? 1 : dir == 2 ? -1 : 0, dir == 1 ? 1 : dir == 3 ? -1 : 0, &e );
			if ( to < 0 ) continue;
			used = qtrue;
			if ( dir > 1 && to < PZ_NODES ) continue;		/* drawn from the other side */
			PZ_NodePos( z, to, &x1, &y1 );
			if ( e == EDGE_GAP ) {
				Segment( p, x, y, x+( x1-x )*0.36f, y+( y1-y )*0.36f, LINE_W, 0.1f, groove, 1 );
				Segment( p, x+( x1-x )*0.64f, y+( y1-y )*0.64f, x1, y1, LINE_W, 0.1f, groove, 1 );
			} else Segment( p, x, y, x1, y1, LINE_W, 0.1f, groove, 1 );
			if ( to >= PZ_NODES ) Disc( p, x1, y1, LINE_W, 12, 0.1f, groove, 1 );
		}
		if ( used ) Disc( p, x, y, LINE_W, 12, 0.1f, groove, 1 );
		if ( z->start[i] ) Disc( p, x, y, LINE_W*2.1f, 16, 0.1f, groove, 1 );
	}

	/* squares */
	for ( i = 0 ; i < z->w*z->h ; i++ ) {
		if ( z->cell[i] == CELL_EMPTY ) continue;
		x = i%z->w+0.5f;
		y = i/z->w+0.5f;
		if ( z->cell[i] == CELL_WHITE ) VectorCopy( white, c );
		else VectorCopy( black, c );
		if ( p->errors.cell[i] && flash > 0 && fade > 0 ) VectorCopy( red, c );
		Quad( p, x-0.2f, y-0.2f, x+0.2f, y+0.2f, 0.2f, c, 1 );
	}

	/* the line */
	if ( active && q.tracing ) {
		if ( PZ_AtEnd( &q.trace ) ) {
			f = 0.8f+0.2f*sin( cg.time*0.012f );
			VectorSet( c, 1, 0.95f*f+0.05f, 0.75f*f );
			DrawLine( p, &q.trace, c, 1 );
		} else DrawLine( p, &q.trace, lineWhite, 1 );
	} else if ( p->solved ) DrawLine( p, &p->line, gold, 1 );
	else if ( fade > 0 ) DrawLine( p, &p->line, black, fade );

	/* hexagons sit on top of the line */
	f = flash > 0 && fade > 0;
	for ( i = 0 ; i < nodes ; i++ ) {
		PZ_NodePos( z, i, &x, &y );
		if ( z->hex[i] ) Hexagon( p, x, y, f && p->errors.hexNode[i] );
		if ( z->right[i] == EDGE_HEX ) Hexagon( p, x+0.5f, y, f && p->errors.hexRight[i] );
		if ( z->up[i] == EDGE_HEX ) Hexagon( p, x, y+0.5f, f && p->errors.hexUp[i] );
	}

	/* cursor, and a pulse on the start while waiting for a click */
	if ( active && !q.tracing ) {
		f = ( cg.time%1400 )/1400.0f;
		for ( i = 0 ; i < nodes ; i++ ) if ( z->start[i] ) {
			PZ_NodePos( z, i, &x, &y );
			Disc( p, x, y, LINE_W*( 2.1f+f*1.6f ), 16, 0.15f, white, 0.45f*( 1-f ) );
		}
		Disc( p, q.cx, q.cy, 0.11f, 12, 0.5f, black, 0.6f );
		Disc( p, q.cx, q.cy, 0.08f, 12, 0.6f, white, 1 );
	}
}

/* Cables run over the ground (or straight up walls) from a panel to whatever it powers. */
static void DrawCable( const cable_t *c ) {
	static const vec3_t off = { 0.13f, 0.13f, 0.15f }, lit = { 1, 0.84f, 0.38f };
	const panel_t *p = &panels[c->panel];
	float done = 0, len, t, amount = 0;
	vec3_t d, side, a, b, mid;
	polyVert_t v[4];
	int i, k, pass;

	if ( p->solved ) {
		amount = ( cg.time-p->solvedTime )/(float)CABLE_TIME;
		if ( amount > 1 ) amount = 1;
	}
	amount *= c->length;
	for ( i = 1 ; i < c->n ; i++ ) {
		VectorSubtract( c->p[i], c->p[i-1], d );
		len = VectorNormalize( d );
		VectorSet( side, -d[1], d[0], 0 );
		if ( fabs( d[2] ) > 0.5f ) VectorSet( side, 1, 0, 0 );
		t = amount-done;
		if ( t < 0 ) t = 0;
		if ( t > len ) t = len;
		VectorMA( c->p[i-1], t, d, mid );
		for ( pass = 0 ; pass < 2 ; pass++ ) {
			if ( pass == 0 ) { if ( t <= 0 ) continue; VectorCopy( c->p[i-1], a ); VectorCopy( mid, b ); }
			else { if ( t >= len ) continue; VectorCopy( mid, a ); VectorCopy( c->p[i], b ); }
			memset( v, 0, sizeof( v ) );
			VectorMA( a, -2, side, v[0].xyz );
			VectorMA( a, 2, side, v[1].xyz );
			VectorMA( b, 2, side, v[2].xyz );
			VectorMA( b, -2, side, v[3].xyz );
			for ( k = 0 ; k < 4 ; k++ ) SetColor( &v[k], pass ? off : lit, 1 );
			trap_R_AddPolyToScene( q.flat, 4, v );
		}
		done += len;
	}
}

/* ================= using a panel ================= */

static int LookedAtPanel( const vec3_t eye, const vec3_t forward ) {
	int i, best = -1;
	float dist, facing, x, y, half, bestDist = REACH;
	vec3_t d, hit;
	panel_t *p;

	for ( i = 0, p = panels ; i < numPanels ; i++, p++ ) {
		if ( !p->placed || !Powered( p ) ) continue;
		facing = -DotProduct( forward, p->normal );
		if ( facing < 0.2f ) continue;
		VectorSubtract( eye, p->origin, d );
		dist = DotProduct( d, p->normal )/facing;
		if ( dist <= 0 || dist > bestDist ) continue;
		VectorMA( eye, dist, forward, hit );
		VectorSubtract( hit, p->origin, d );
		x = DotProduct( d, p->right );
		y = DotProduct( d, p->up );
		half = p->size*0.65f;
		if ( x < -half || x > half || y < -half || y > half ) continue;
		best = i;
		bestDist = dist;
	}
	return best;
}

static void EnterFocus( int num ) {
	q.focus = q.focusFrom = num;
	q.tracing = qfalse;
	q.cx = panels[num].pz.w*0.5f;
	q.cy = panels[num].pz.h*0.5f;
	CG_Capture( qtrue );
}

void Game_Released( void ) {
	if ( q.focus < 0 ) return;
	if ( q.tracing ) trap_S_StartLocalSound( q.sndCancel, CHAN_LOCAL_SOUND );
	q.focus = -1;
	q.tracing = qfalse;
	CG_Capture( qfalse );
}

static void Submit( panel_t *p ) {
	trace_path_t line = q.trace;

	if ( line.to >= 0 ) {			/* nearly at the tip counts */
		line.node[line.n++] = line.to;
		line.to = -1;
	}
	q.tracing = qfalse;
	p->line = line;
	if ( PZ_Check( &p->pz, line.node, line.n, &p->errors ) ) {
		qboolean first = !p->solved;
		p->solved = qtrue;
		p->failTime = 0;
		if ( first ) {
			p->solvedTime = cg.time;
			trap_SendClientCommand( va( "open %s", p->pz.id ) );
		}
		trap_S_StartLocalSound( q.sndSolve, CHAN_LOCAL_SOUND );
		Save();
		Game_Released();
	} else {
		p->failTime = cg.time;
		trap_S_StartLocalSound( q.sndFail, CHAN_LOCAL_SOUND );
	}
}

void Game_Key( int key, qboolean down ) {
	panel_t *p;
	float x, y;
	int i;

	if ( !down || q.focus < 0 ) return;
	p = &panels[q.focus];
	if ( key == K_MOUSE2 ) {
		if ( q.tracing ) {
			q.tracing = qfalse;
			trap_S_StartLocalSound( q.sndCancel, CHAN_LOCAL_SOUND );
		} else Game_Released();
		return;
	}
	if ( key == 'w' || key == 'a' || key == 's' || key == 'd' ) {
		if ( !q.tracing ) Game_Released();		/* walking away is the natural way out */
		return;
	}
	if ( key != K_MOUSE1 ) return;
	if ( q.tracing ) {
		if ( PZ_AtEnd( &q.trace ) ) Submit( p );
		else {
			q.tracing = qfalse;
			trap_S_StartLocalSound( q.sndCancel, CHAN_LOCAL_SOUND );
		}
		return;
	}
	for ( i = 0 ; i < ( p->pz.w+1 )*( p->pz.h+1 ) ; i++ ) {
		if ( !p->pz.start[i] ) continue;
		PZ_NodePos( &p->pz, i, &x, &y );
		if ( fabs( x-q.cx ) > 0.4f || fabs( y-q.cy ) > 0.4f ) continue;
		PZ_Begin( &q.trace, i );
		q.tracing = qtrue;
		p->failTime = 0;
		trap_S_StartLocalSound( q.sndStart, CHAN_LOCAL_SOUND );
		return;
	}
}

void Game_Mouse( int dx, int dy ) {
	panel_t *p;
	float scale, m, x, y;
	char sens[16];

	if ( q.focus < 0 ) return;
	p = &panels[q.focus];
	/* same hand movement per inch of board whatever the grid, and follow the look sensitivity */
	trap_Cvar_VariableStringBuffer( "sensitivity", sens, sizeof( sens ) );
	scale = 0.033f*atof( sens )/p->cell;
	if ( q.tracing ) {
		PZ_Move( &p->pz, &q.trace, dx*scale, -dy*scale );
		/* leave the free cursor where the line ends */
		PZ_NodePos( &p->pz, q.trace.node[q.trace.n-1], &q.cx, &q.cy );
		if ( q.trace.to >= 0 ) {
			PZ_NodePos( &p->pz, q.trace.to, &x, &y );
			q.cx += ( x-q.cx )*q.trace.t;
			q.cy += ( y-q.cy )*q.trace.t;
		}
		return;
	}
	m = p->size*0.5f/p->cell;
	q.cx = Com_Clamp( p->pz.w*0.5f-m, p->pz.w*0.5f+m, q.cx+dx*scale );
	q.cy = Com_Clamp( p->pz.h*0.5f-m, p->pz.h*0.5f+m, q.cy-dy*scale );
}

/* ================= frame ================= */

void Game_View( refdef_t *rd, vec3_t eye, vec3_t angles, int dt ) {
	vec3_t target, targetAngles, dir;
	panel_t *p;
	float f, dist;
	int i;

	if ( q.focus < 0 && q.focusAmount <= 0 && cg.clicked ) {
		AngleVectors( angles, dir, NULL, NULL );
		i = LookedAtPanel( eye, dir );
		if ( i >= 0 ) EnterFocus( i );
	}
	q.focusAmount = Com_Clamp( 0, 1, q.focusAmount+( q.focus >= 0 ? dt : -dt )/(float)FOCUS_TIME );
	if ( q.focusAmount <= 0 || q.focusFrom < 0 ) return;
	p = &panels[q.focusFrom];
	f = q.focusAmount*q.focusAmount*( 3-2*q.focusAmount );
	dist = p->size*0.64f/tan( rd->fov_y*M_PI/360 );
	VectorMA( p->origin, dist, p->normal, target );
	VectorNegate( p->normal, dir );
	vectoangles( dir, targetAngles );
	for ( i = 0 ; i < 3 ; i++ ) {
		eye[i] += ( target[i]-eye[i] )*f;
		angles[i] += AngleNormalize180( targetAngles[i]-angles[i] )*f;
	}
}

void Game_Scene( const refdef_t *rd ) {
	int i;
	for ( i = 0 ; i < numCables ; i++ ) DrawCable( &cables[i] );
	for ( i = 0 ; i < numPanels ; i++ ) if ( panels[i].placed ) DrawPanel( &panels[i], i == q.focus );
	trap_S_AddLoopingSound( cg.ps.clientNum, rd->vieworg, vec3_origin, q.sndWind );
}

void Game_Draw2D( void ) {
	static const vec4_t dot = { 1, 1, 1, 0.55f };
	float w = cg.gl.vidHeight/90.0f;
	if ( q.focus < 0 ) CG_FillRect( ( cg.gl.vidWidth-w )/2, ( cg.gl.vidHeight-w )/2, w, w, dot, q.cursor );
}
