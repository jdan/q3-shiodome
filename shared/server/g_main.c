/* Server module for every game here: one player walking around, doors, lifts, and trains. */
#include "../../engine/code/qcommon/q_shared.h"
#include "../../engine/code/game/bg_public.h"
#include "../common/walk.h"
#include "../../engine/code/game/g_public.h"
#include "g_train.h"

#define MAX_ENTS	256
#define DOOR_TIME	2600
#define MAX_LIFTS	8
#define LIFT_TIME	1500			/* standing in the car before it has moved */

typedef struct {
	entityState_t	s;			/* these two must come first; the engine reads them */
	entityShared_t	r;
	char			name[32];	/* opened by the client command "open <name>" */
	vec3_t			move;		/* offset when open */
	qboolean		open;
	qboolean		gate;		/* solid only while Ride_GateOpen says no */
	qboolean		linked;
} gentity_t;

typedef struct {
	playerState_t	ps;			/* must come first */
} gclient_t;

static gentity_t	ents[MAX_ENTS];
static gclient_t	clients[MAX_CLIENTS];
static int			numEnts, levelTime;
static vec3_t		spawnOrigin, spawnAngles;
static float		walkSpeed;

/* A lift is a box to stand in. After a moment the view fades and the player is moved to the other floor. */
typedef struct { vec3_t mins, maxs, move; } lift_t;
static lift_t		lifts[MAX_LIFTS];
static int			numLifts;
static int			liftSince;		/* when the player stepped in, or 0 */
static qboolean		liftDone;		/* already moved; wait until they step out */
static int			lastWhere;
static int			fadeFrom;		/* when the fade back in began */

void	trap_Print( const char *text );
void	trap_Error( const char *text );
int		trap_Cvar_VariableIntegerValue( const char *name );
void	trap_Cvar_VariableStringBuffer( const char *name, char *buf, int size );
void	trap_LocateGameData( gentity_t *ents, int num, int size, playerState_t *clients, int sizeClient );
void	trap_GetUsercmd( int clientNum, usercmd_t *cmd );
void	trap_LinkEntity( gentity_t *ent );
void	trap_UnlinkEntity( gentity_t *ent );
void	trap_SetBrushModel( gentity_t *ent, const char *name );
void	trap_Trace( trace_t *tr, const vec3_t start, const vec3_t mins, const vec3_t maxs, const vec3_t end, int pass, int mask );
int		trap_PointContents( const vec3_t point, int pass );
void	trap_Argv( int n, char *buffer, int size );

static void Init( int time );
static void ClientBegin( int num );
static void ClientThink( int num );
static void ClientCommand( int num );
static void RunFrame( int time );

/* Must be the first function in the module: the engine enters at address 0. */
intptr_t vmMain( int command, int arg0, int arg1, int arg2, int arg3, int arg4, int arg5, int arg6, int arg7, int arg8, int arg9, int arg10, int arg11 ) {
	switch ( command ) {
	case GAME_INIT:				Init( arg0 ); return 0;
	case GAME_CLIENT_BEGIN:		ClientBegin( arg0 ); return 0;
	case GAME_CLIENT_THINK:		ClientThink( arg0 ); return 0;
	case GAME_CLIENT_COMMAND:	ClientCommand( arg0 ); return 0;
	case GAME_RUN_FRAME:		RunFrame( arg0 ); return 0;
	}
	return 0;		/* includes GAME_CLIENT_CONNECT, where 0 means "allowed" */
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

static void SpawnEntity( const spawn_t *e ) {
	gentity_t *ent;
	lift_t *l;

	Walk_Entity( e );
	Train_Entity( e );
	if ( Spawn_Is( e, "worldspawn" ) ) {
		walkSpeed = Spawn_Float( e, "speed", 190 );
	} else if ( Spawn_Is( e, "info_player_start" ) ) {
		Spawn_Vec( e, "origin", spawnOrigin );
		VectorSet( spawnAngles, 0, Spawn_Float( e, "angle", 0 ), 0 );
	} else if ( Spawn_Is( e, "trigger_lift" ) && numLifts < MAX_LIFTS ) {
		l = &lifts[numLifts++];
		Spawn_Vec( e, "mins", l->mins );
		Spawn_Vec( e, "maxs", l->maxs );
		Spawn_Vec( e, "move", l->move );
	} else if ( Spawn_Is( e, "func_gate" ) ) {
		if ( numEnts == MAX_ENTS ) Com_Error( ERR_DROP, "too many entities" );
		ent = &ents[numEnts];
		ent->s.number = numEnts++;
		ent->gate = qtrue;
		Q_strncpyz( ent->name, Spawn_String( e, "name", "" ), sizeof( ent->name ) );
		trap_SetBrushModel( ent, Spawn_String( e, "model", "" ) );
		ent->r.ownerNum = ENTITYNUM_NONE;
	} else if ( Spawn_Is( e, "func_door" ) ) {
		if ( numEnts == MAX_ENTS ) Com_Error( ERR_DROP, "too many entities" );
		ent = &ents[numEnts];
		ent->s.number = numEnts++;
		ent->s.eType = ET_MOVER;
		Q_strncpyz( ent->name, Spawn_String( e, "name", "" ), sizeof( ent->name ) );
		Spawn_Vec( e, "move", ent->move );
		trap_SetBrushModel( ent, Spawn_String( e, "model", "" ) );
		ent->s.pos.trType = TR_STATIONARY;
		ent->r.svFlags = SVF_USE_CURRENT_ORIGIN;
		ent->r.ownerNum = ENTITYNUM_NONE;		/* 0 would mean the player owns it, and could walk through */
		trap_LinkEntity( ent );
	}
}

static void Init( int time ) {
	static spawn_t e;
	char text[64], *p;
	float v[4];
	int n;

	levelTime = time;
	memset( ents, 0, sizeof( ents ) );
	memset( clients, 0, sizeof( clients ) );
	numEnts = MAX_CLIENTS;
	lastWhere = numLifts = liftSince = liftDone = fadeFrom = 0;
	Walk_Init();
	Train_Init();
	Ride_Init();
	while ( Spawn_Read( &e ) ) SpawnEntity( &e );
	/* "x,y,angle" or "x,y,angle,z" starts the player somewhere else, for working on one part of a level */
	trap_Cvar_VariableStringBuffer( "g_spawn", text, sizeof( text ) );
	for ( p = text ; *p ; p++ ) if ( *p == ',' ) *p = ' ';
	n = Spawn_Floats( text, v, 4 );
	if ( n >= 3 ) {
		VectorSet( spawnOrigin, v[0], v[1], n > 3 ? v[3] : spawnOrigin[2] );
		VectorSet( spawnAngles, 0, v[2], 0 );
	}
	trap_LocateGameData( ents, numEnts, sizeof( gentity_t ), &clients[0].ps, sizeof( gclient_t ) );
}

static void ClientBegin( int num ) {
	gentity_t *ent = &ents[num];
	playerState_t *ps = &clients[num].ps;
	usercmd_t cmd;
	int i;

	memset( ps, 0, sizeof( *ps ) );
	trap_GetUsercmd( num, &cmd );
	ps->clientNum = num;
	ps->commandTime = levelTime;
	ps->pm_type = PM_NORMAL;
	ps->stats[STAT_HEALTH] = 100;
	ps->speed = walkSpeed;
	ps->gravity = 800;
	VectorCopy( spawnOrigin, ps->origin );
	for ( i = 0 ; i < 3 ; i++ ) ps->delta_angles[i] = ANGLE2SHORT( spawnAngles[i] ) - cmd.angles[i];
	VectorCopy( spawnAngles, ps->viewangles );

	ent->s.number = num;
	VectorSet( ent->r.mins, -15, -15, -24 );
	VectorSet( ent->r.maxs, 15, 15, 32 );
	ent->r.contents = CONTENTS_BODY;
	ent->r.ownerNum = ENTITYNUM_NONE;
	VectorCopy( ps->origin, ent->r.currentOrigin );
	BG_PlayerStateToEntityState( ps, &ent->s, qtrue );
	trap_LinkEntity( ent );
}

static void RideLift( playerState_t *ps, int fade ) {
	lift_t *l = NULL;
	int i, t;

	for ( i = 0 ; i < numLifts && !l ; i++ )
		if ( ps->origin[0] > lifts[i].mins[0] && ps->origin[0] < lifts[i].maxs[0]
			&& ps->origin[1] > lifts[i].mins[1] && ps->origin[1] < lifts[i].maxs[1]
			&& ps->origin[2] > lifts[i].mins[2] && ps->origin[2] < lifts[i].maxs[2] ) l = &lifts[i];
	if ( !l ) {
		liftSince = 0;
		liftDone = qfalse;
	} else if ( !liftDone ) {
		if ( !liftSince ) liftSince = levelTime;
		t = levelTime-liftSince;
		fade = ( t-600 )*100/( LIFT_TIME-600 );
		if ( t >= LIFT_TIME ) {
			VectorAdd( ps->origin, l->move, ps->origin );
			ps->eFlags ^= EF_TELEPORT_BIT;
			liftDone = qtrue;
			fadeFrom = levelTime;
		}
	}
	if ( fadeFrom && levelTime-fadeFrom < 900 ) fade = 100-( levelTime-fadeFrom )/9;
	ps->stats[STAT_FADE] = fade < 0 ? 0 : fade > 100 ? 100 : fade;
}

static void ClientThink( int num ) {
	gentity_t *ent = &ents[num];
	pmove_t pm;

	memset( &pm, 0, sizeof( pm ) );
	pm.ps = &clients[num].ps;
	trap_GetUsercmd( num, &pm.cmd );
	if ( pm.cmd.serverTime > levelTime+200 ) pm.cmd.serverTime = levelTime+200;
	if ( pm.cmd.serverTime < levelTime-1000 ) pm.cmd.serverTime = levelTime-1000;
	if ( pm.cmd.serverTime <= pm.ps->commandTime ) return;
	pm.trace = trap_Trace;
	pm.pointcontents = trap_PointContents;
	Walk_Move( &pm );
	RideLift( pm.ps, Ride_Think( pm.ps, levelTime ) );
	/* "g_where 1" logs the player's position twice a second, their train, and which stops have doors open, for tests */
	if ( levelTime-lastWhere >= 500 && trap_Cvar_VariableIntegerValue( "g_where" ) ) {
		lastWhere = levelTime;
		Com_Printf( "where %i %i %i train %i open %i%i%i\n", (int)pm.ps->origin[0], (int)pm.ps->origin[1], (int)pm.ps->origin[2], pm.ps->stats[STAT_TRAIN],
			Ride_GateOpen( "stop0", pm.ps, levelTime ), Ride_GateOpen( "stop1", pm.ps, levelTime ), Ride_GateOpen( "stop2", pm.ps, levelTime ) );
	}

	VectorCopy( pm.ps->origin, ent->r.currentOrigin );
	VectorCopy( pm.mins, ent->r.mins );
	VectorCopy( pm.maxs, ent->r.maxs );
	BG_PlayerStateToEntityState( pm.ps, &ent->s, qtrue );
	trap_LinkEntity( ent );
}

/* "open <name> [now]": the client decides when; "now" skips the animation when restoring a save. */
static void ClientCommand( int num ) {
	char cmd[32], name[32], now[8];
	gentity_t *ent;
	int i;

	trap_Argv( 0, cmd, sizeof( cmd ) );
	if ( strcmp( cmd, "open" ) ) return;
	trap_Argv( 1, name, sizeof( name ) );
	trap_Argv( 2, now, sizeof( now ) );
	for ( i = MAX_CLIENTS ; i < numEnts ; i++ ) {
		ent = &ents[i];
		if ( ent->open || strcmp( ent->name, name ) ) continue;
		ent->open = qtrue;
		ent->s.pos.trType = TR_LINEAR_STOP;
		ent->s.pos.trDuration = DOOR_TIME;
		ent->s.pos.trTime = now[0] ? levelTime-DOOR_TIME : levelTime+900;	/* a beat after the cause */
		VectorScale( ent->move, 1000.0f/DOOR_TIME, ent->s.pos.trDelta );
	}
}

static void RunFrame( int time ) {
	gentity_t *ent;
	int i;

	levelTime = time;
	Ride_ClearGates( &clients[0].ps, time );
	for ( i = MAX_CLIENTS ; i < numEnts ; i++ ) {
		ent = &ents[i];
		if ( ent->gate && ent->linked == Ride_GateOpen( ent->name, &clients[0].ps, time ) ) {
			ent->linked = !ent->linked;
			if ( ent->linked ) trap_LinkEntity( ent ); else trap_UnlinkEntity( ent );
		}
		if ( !ent->open ) continue;
		BG_EvaluateTrajectory( &ent->s.pos, time, ent->r.currentOrigin );
		trap_LinkEntity( ent );
	}
}
