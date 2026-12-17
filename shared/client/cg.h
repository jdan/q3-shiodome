/* What the shared client core offers a game, and what each game must supply. */
#ifndef CG_H
#define CG_H

#include "../../engine/code/qcommon/q_shared.h"
#include "../../engine/code/renderercommon/tr_types.h"
#include "../../engine/code/game/bg_public.h"
#include "../../engine/code/client/keycodes.h"
#include "../../engine/code/cgame/cg_public.h"
#include "../common/walk.h"
#include "../common/train.h"

/* ---- engine calls ---- */

void	trap_Print( const char *s );
void	trap_Error( const char *s );
void	trap_Cvar_VariableStringBuffer( const char *name, char *buf, int size );
int		trap_FS_FOpenFile( const char *path, fileHandle_t *f, fsMode_t mode );
void	trap_FS_Read( void *buf, int len, fileHandle_t f );
void	trap_FS_Write( const void *buf, int len, fileHandle_t f );
void	trap_FS_FCloseFile( fileHandle_t f );
void	trap_SendClientCommand( const char *s );
void	trap_CM_LoadMap( const char *name );
clipHandle_t trap_CM_InlineModel( int index );
int		trap_CM_PointContents( const vec3_t p, clipHandle_t model );
void	trap_CM_BoxTrace( trace_t *tr, const vec3_t start, const vec3_t end, const vec3_t mins, const vec3_t maxs, clipHandle_t model, int mask );
void	trap_CM_TransformedBoxTrace( trace_t *tr, const vec3_t start, const vec3_t end, const vec3_t mins, const vec3_t maxs, clipHandle_t model, int mask, const vec3_t origin, const vec3_t angles );
void	trap_S_StartLocalSound( sfxHandle_t sfx, int channel );
void	trap_S_StartSound( vec3_t origin, int ent, int channel, sfxHandle_t sfx );
void	trap_S_Respatialize( int ent, const vec3_t origin, vec3_t axis[3], int inwater );
void	trap_S_ClearLoopingSounds( qboolean killall );
void	trap_S_AddLoopingSound( int ent, const vec3_t origin, const vec3_t velocity, sfxHandle_t sfx );
sfxHandle_t trap_S_RegisterSound( const char *name, qboolean compressed );
void	trap_R_LoadWorldMap( const char *name );
qhandle_t trap_R_RegisterModel( const char *name );
qhandle_t trap_R_RegisterShader( const char *name );
qhandle_t trap_R_RegisterShaderNoMip( const char *name );
void	trap_R_ClearScene( void );
void	trap_R_AddRefEntityToScene( const refEntity_t *ent );
void	trap_R_AddPolyToScene( qhandle_t shader, int num, const polyVert_t *verts );
void	trap_R_RenderScene( const refdef_t *rd );
void	trap_R_SetColor( const float *rgba );
void	trap_R_DrawStretchPic( float x, float y, float w, float h, float s1, float t1, float s2, float t2, qhandle_t shader );
void	trap_GetGlconfig( glconfig_t *gl );
void	trap_GetGameState( gameState_t *gs );
void	trap_GetCurrentSnapshotNumber( int *num, int *time );
qboolean trap_GetSnapshot( int num, snapshot_t *snap );
int		trap_GetCurrentCmdNumber( void );
qboolean trap_GetUserCmd( int num, usercmd_t *cmd );
void	trap_SetUserCmdValue( int weapon, float sensitivity );
int		trap_Key_GetCatcher( void );
void	trap_Key_SetCatcher( int catcher );
void	trap_S_AddRealLoopingSound( int entityNum, const vec3_t origin, const vec3_t velocity, sfxHandle_t sfx );

/* ---- the core ---- */

typedef struct {
	glconfig_t		gl;
	int				time, lastTime;		/* milliseconds */
	snapshot_t		snap;
	playerState_t	ps;					/* predicted */
	vec3_t			eye, angles;		/* where the player is looking from, before Game_View */
	qboolean		clicked;			/* attack was pressed this frame, and the game has the mouse */
	qboolean		started;
	float			viewZ;
	qboolean		attackHeld;
	qhandle_t		white;
	sfxHandle_t		sndDoor;
} cg_t;
extern cg_t cg;

int		CG_LoadText( const char *path, char *buf, int size );	/* 0 if missing */
void	CG_Capture( qboolean on );								/* send keys and mouse to Game_Key / Game_Mouse */
void	CG_FillRect( float x, float y, float w, float h, const float *rgba, qhandle_t shader );

/* cg_train.c; does nothing in a map without trains */
void	CG_InitTrains( void );
void	CG_TrainEntity( const spawn_t *e );
void	CG_RideView( vec3_t eye, vec3_t angles );				/* from the still copy of the train to the moving one */
void	CG_AddTrains( const vec3_t ear );

/* ---- each game implements these ---- */

void	Game_Init( const char *map );
void	Game_Entity( const spawn_t *e );		/* called for every entity in the map */
void	Game_Start( void );						/* once, after loading and before the first frame */
void	Game_View( refdef_t *rd, vec3_t eye, vec3_t angles, int dt );	/* adjust the camera */
void	Game_Scene( const refdef_t *rd );		/* add things to the world, and looping sounds */
void	Game_Draw2D( void );
void	Game_Key( int key, qboolean down );		/* only while captured */
void	Game_Mouse( int dx, int dy );
void	Game_Released( void );					/* Esc took the capture away */

#endif
