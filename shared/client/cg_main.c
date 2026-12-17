/* Client core shared by every game: loading, prediction, the first-person camera, doors and footsteps. */
#include "cg.h"

cg_t cg;

/* "ambient" entities: a sound that loops at one place, heard from nearby */
#define MAX_AMBIENCE 32
#define AMBIENCE_ENTITY 900		/* the engine plays one loop per entity, so each borrows an unused number */
static struct { vec3_t origin; sfxHandle_t sound; } ambience[MAX_AMBIENCE];
static int numAmbience;

static void Init( void );
static void LoadSteps( const char *used );
static void DrawFrame( int time );

/* Must be the first function in the module: the engine enters at address 0. */
intptr_t vmMain( int command, int arg0, int arg1, int arg2, int arg3, int arg4, int arg5, int arg6, int arg7, int arg8, int arg9, int arg10, int arg11 ) {
	switch ( command ) {
	case CG_INIT:				Init(); return 0;
	case CG_DRAW_ACTIVE_FRAME:	DrawFrame( arg0 ); return 0;
	case CG_KEY_EVENT:			Game_Key( arg0, arg1 ); return 0;
	case CG_MOUSE_EVENT:		Game_Mouse( arg0, arg1 ); return 0;
	case CG_EVENT_HANDLING:		Game_Released(); return 0;
	case CG_CROSSHAIR_PLAYER:
	case CG_LAST_ATTACKER:		return -1;
	}
	return 0;
}

void QDECL Com_Printf( const char *fmt, ... ) {
	va_list ap;
	char text[1024];
	va_start( ap, fmt );
	Q_vsnprintf( text, sizeof( text ), fmt, ap );
	va_end( ap );
	trap_Print( text );
}

void QDECL Com_Error( int level, const char *fmt, ... ) {
	va_list ap;
	char text[1024];
	va_start( ap, fmt );
	Q_vsnprintf( text, sizeof( text ), fmt, ap );
	va_end( ap );
	trap_Error( text );
}

int CG_LoadText( const char *path, char *buf, int size ) {
	fileHandle_t f;
	int len = trap_FS_FOpenFile( path, &f, FS_READ );

	buf[0] = 0;
	if ( !f ) return 0;
	if ( len < 0 || len >= size ) {
		Com_Printf( "%s is too big\n", path );
		len = 0;
	}
	trap_FS_Read( buf, len, f );
	buf[len] = 0;
	trap_FS_FCloseFile( f );
	return len;
}

void CG_Capture( qboolean on ) {
	int c = trap_Key_GetCatcher();
	trap_Key_SetCatcher( on ? c | KEYCATCH_CGAME : c & ~KEYCATCH_CGAME );
	if ( !on ) cg.attackHeld = qtrue;		/* the click that let go is not a new click */
}

void CG_FillRect( float x, float y, float w, float h, const float *rgba, qhandle_t shader ) {
	trap_R_SetColor( rgba );
	trap_R_DrawStretchPic( x, y, w, h, 0, 0, 1, 1, shader );
	trap_R_SetColor( NULL );
}

static void Init( void ) {
	static spawn_t e;
	char map[64];

	memset( &cg, 0, sizeof( cg ) );
	trap_GetGlconfig( &cg.gl );
	trap_Cvar_VariableStringBuffer( "mapname", map, sizeof( map ) );
	trap_CM_LoadMap( va( "maps/%s.bsp", map ) );
	trap_R_LoadWorldMap( va( "maps/%s.bsp", map ) );
	cg.white = trap_R_RegisterShader( "flatcolor" );
	cg.sndDoor = trap_S_RegisterSound( "sound/door.wav", qfalse );

	Walk_Init();
	Train_Init();
	CG_InitTrains();
	numAmbience = 0;
	Game_Init( map );
	while ( Spawn_Read( &e ) ) {
		Walk_Entity( &e );
		Train_Entity( &e );
		CG_TrainEntity( &e );
		if ( Spawn_Is( &e, "worldspawn" ) ) LoadSteps( Spawn_String( &e, "steps", "" ) );
		Game_Entity( &e );
		if ( !Spawn_Is( &e, "ambient" ) || numAmbience == MAX_AMBIENCE ) continue;
		Spawn_Vec( &e, "origin", ambience[numAmbience].origin );
		ambience[numAmbience++].sound = trap_S_RegisterSound( Spawn_String( &e, "sound", "" ), qfalse );
	}
}

/* ================= prediction ================= */

static void Trace( trace_t *out, const vec3_t start, const vec3_t mins, const vec3_t maxs, const vec3_t end, int pass, int mask ) {
	entityState_t *es;
	trace_t tr;
	vec3_t origin;
	int i;

	trap_CM_BoxTrace( out, start, end, mins, maxs, 0, mask );
	out->entityNum = out->fraction != 1.0 ? ENTITYNUM_WORLD : ENTITYNUM_NONE;
	for ( i = 0 ; i < cg.snap.numEntities ; i++ ) {
		es = &cg.snap.entities[i];
		if ( es->solid != SOLID_BMODEL ) continue;
		BG_EvaluateTrajectory( &es->pos, cg.time, origin );
		trap_CM_TransformedBoxTrace( &tr, start, end, mins, maxs, trap_CM_InlineModel( es->modelindex ), mask, origin, vec3_origin );
		if ( tr.allsolid || tr.fraction < out->fraction ) {
			tr.entityNum = es->number;
			*out = tr;
		}
	}
}

static int PointContents( const vec3_t p, int pass ) {
	return trap_CM_PointContents( p, 0 );
}

static void Predict( void ) {
	pmove_t pm;
	int num, i;

	cg.ps = cg.snap.ps;
	num = trap_GetCurrentCmdNumber();
	for ( i = num-CMD_BACKUP+1 ; i <= num ; i++ ) {
		memset( &pm, 0, sizeof( pm ) );
		if ( i < 1 || !trap_GetUserCmd( i, &pm.cmd ) ) continue;
		if ( pm.cmd.serverTime <= cg.ps.commandTime ) continue;
		pm.ps = &cg.ps;
		pm.trace = Trace;
		pm.pointcontents = PointContents;
		Walk_Move( &pm );
	}
}

/* ================= frame ================= */

static void SetupView( refdef_t *rd, int dt ) {
	usercmd_t cmd;
	float z;

	memset( rd, 0, sizeof( *rd ) );
	rd->width = cg.gl.vidWidth;
	rd->height = cg.gl.vidHeight;
	rd->time = cg.time;
	rd->fov_y = 62;			/* horizontal follows from the window shape */
	rd->fov_x = 2*atan2( tan( rd->fov_y*M_PI/360 )*rd->width/rd->height, 1 )*180/M_PI;
	memcpy( rd->areamask, cg.snap.areamask, sizeof( rd->areamask ) );

	/* ease over steps instead of snapping */
	VectorCopy( cg.ps.origin, cg.eye );
	z = cg.eye[2]+cg.ps.viewheight;
	if ( fabs( z-cg.viewZ ) > 48 ) cg.viewZ = z;
	cg.viewZ += ( z-cg.viewZ )*( dt > 80 ? 1 : dt/80.0f );
	cg.eye[2] = cg.viewZ;
	VectorCopy( cg.ps.viewangles, cg.angles );
	CG_RideView( cg.eye, cg.angles );

	trap_GetUserCmd( trap_GetCurrentCmdNumber(), &cmd );
	cg.clicked = ( cmd.buttons & BUTTON_ATTACK ) && !cg.attackHeld;
	cg.attackHeld = ( cmd.buttons & BUTTON_ATTACK ) != 0;
	if ( trap_Key_GetCatcher() & KEYCATCH_CGAME ) cg.clicked = qfalse;

	VectorCopy( cg.eye, rd->vieworg );
	Game_View( rd, rd->vieworg, cg.angles, dt );
	AnglesToAxis( cg.angles, rd->viewaxis );
}

static void AddDoors( void ) {
	entityState_t *es;
	refEntity_t re;
	int i;

	for ( i = 0 ; i < cg.snap.numEntities ; i++ ) {
		es = &cg.snap.entities[i];
		if ( es->eType != ET_MOVER ) continue;
		memset( &re, 0, sizeof( re ) );
		re.hModel = trap_R_RegisterModel( va( "*%i", es->modelindex ) );
		BG_EvaluateTrajectory( &es->pos, cg.time, re.origin );
		VectorCopy( re.origin, re.oldorigin );
		AxisCopy( axisDefault, re.axis );
		trap_R_AddRefEntityToScene( &re );
		if ( es->pos.trType == TR_LINEAR_STOP && cg.lastTime < es->pos.trTime && cg.time >= es->pos.trTime )
			trap_S_StartLocalSound( cg.sndDoor, CHAN_LOCAL_SOUND );
	}
}

/* What the floor is made of: mapc.mjs puts the surface's number in the top bits of its flags, in this order. */
#define STEP_KINDS	6
#define STEP_SOUNDS	8
#define STEP_SHIFT	24
static const char	*stepNames[STEP_KINDS] = { "concrete", "tile", "metal", "wood", "grass", "gravel" };
static sfxHandle_t	stepSounds[STEP_KINDS][STEP_SOUNDS][2];		/* [2]: walking, running */
static int			lastStep, lastKind = -1;

/* The map's worldspawn says which kinds it uses: "tile=shio/hall,shio/floor;metal=shio/steel". The rest is concrete. */
static void LoadSteps( const char *used ) {
	int i, j;
	for ( i = 0 ; i < STEP_KINDS ; i++ ) {
		if ( i && !strstr( used, va( "%s=", stepNames[i] ) ) ) continue;
		for ( j = 0 ; j < STEP_SOUNDS ; j++ ) {
			stepSounds[i][j][0] = trap_S_RegisterSound( va( "sound/step/%s%iw.ogg", stepNames[i], j ), qfalse );
			stepSounds[i][j][1] = trap_S_RegisterSound( va( "sound/step/%s%ir.ogg", stepNames[i], j ), qfalse );
		}
	}
}

static qboolean LogSteps( void ) {
	char s[8];
	trap_Cvar_VariableStringBuffer( "g_where", s, sizeof( s ) );
	return atoi( s ) != 0;
}

/* A step every so many units walked, with longer strides at speed. Quake's own stride timer stalls on stairs. */
static void Footsteps( int dt ) {
	static const vec3_t mins = { -6, -6, -24 }, maxs = { 6, 6, 32 };
	static float walked;
	float speed = sqrt( cg.ps.velocity[0]*cg.ps.velocity[0]+cg.ps.velocity[1]*cg.ps.velocity[1] ), stride = 20+0.24f*speed;
	int kind, step;
	trace_t tr;
	vec3_t down;

	if ( speed < 30 ) {
		walked = 0.6f;			/* in strides: the first step comes quickly */
		return;
	}
	walked += speed*dt*0.001f/stride;
	if ( walked < 1 ) return;
	walked -= 1;
	if ( walked > 1 ) walked = 0;
	VectorCopy( cg.ps.origin, down );
	down[2] -= 24;				/* going down stairs, the feet are often a little off the floor */
	Trace( &tr, cg.ps.origin, mins, maxs, down, cg.ps.clientNum, MASK_PLAYERSOLID );
	if ( tr.fraction == 1 ) return;
	kind = ( tr.surfaceFlags >> STEP_SHIFT ) & 15;
	if ( kind >= STEP_KINDS ) kind = 0;
	step = rand() % ( STEP_SOUNDS-1 );
	if ( step >= lastStep ) step++;			/* never the same one twice running */
	lastStep = step;
	trap_S_StartLocalSound( stepSounds[kind][step][speed > 140], CHAN_BODY );
	if ( kind != lastKind && LogSteps() ) Com_Printf( "walking on %s\n", stepNames[kind] );
	lastKind = kind;
}

static void AddAmbience( void ) {
	int i;
	for ( i = 0 ; i < numAmbience ; i++ ) trap_S_AddRealLoopingSound( AMBIENCE_ENTITY+i, ambience[i].origin, vec3_origin, ambience[i].sound );
}

static void DrawFrame( int time ) {
	static const vec4_t black = { 0, 0, 0, 1 };
	refdef_t rd;
	vec4_t fade;
	int num, snapTime, dt;

	trap_GetCurrentSnapshotNumber( &num, &snapTime );
	trap_GetSnapshot( num, &cg.snap );
	if ( !cg.snap.serverTime ) return;

	cg.lastTime = cg.time ? cg.time : time;
	cg.time = time;
	dt = cg.time-cg.lastTime;
	trap_SetUserCmdValue( 0, 1 );
	if ( !cg.started ) {
		cg.started = qtrue;
		Game_Start();
	}

	Predict();
	Footsteps( dt );
	SetupView( &rd, dt );

	trap_R_ClearScene();
	trap_S_ClearLoopingSounds( qfalse );
	AddDoors();
	AddAmbience();
	CG_AddTrains( rd.vieworg );
	Game_Scene( &rd );
	trap_R_RenderScene( &rd );
	trap_S_Respatialize( cg.ps.clientNum, rd.vieworg, rd.viewaxis, 0 );

	Game_Draw2D();
	if ( cg.ps.stats[STAT_FADE] > 0 ) {
		Vector4Copy( black, fade );
		fade[3] = cg.ps.stats[STAT_FADE]*0.01f;
		CG_FillRect( 0, 0, cg.gl.vidWidth, cg.gl.vidHeight, fade, cg.white );
	}
}
