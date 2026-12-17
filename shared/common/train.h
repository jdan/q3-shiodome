/* Trains that run to a timetable. Where each one is depends only on the time, so server and client always agree.

   Walking about inside something that moves and turns is beyond Quake's physics, so nobody really does. The map holds
   a still, invisible copy of the train (the "yard"), and whoever steps through a train's doors is moved to the same spot
   in that copy. STAT_TRAIN says which train they are on, and the client puts their eyes where that train really is. */
#ifndef TRAIN_H
#define TRAIN_H

#include "spawn.h"

#define STAT_TRAIN		10				/* player stat: 0, or the number of the train they are on, plus one */
#define TRAIN_CARS		6
#define TRAIN_STOPS		3				/* 0: first platform, outward. 1: far end. 2: first platform, back */
#define TRAIN_MAX		4

typedef struct {
	int			route;					/* 0 out, 1 back. Distances on both run the same way: towards the far end */
	float		s, speed;				/* distance of the middle of the train along the route, and metres-per-second-like speed */
	int			stop;					/* which stop it is standing at, or -1 */
	int			next;					/* the stop it is heading for, or -1 when leaving the map */
	float		open;					/* doors: 0 shut to 1 open */
	float		since, left;			/* seconds since arriving or leaving, and until the opposite */
	qboolean	hidden;					/* off the end of the map */
} trainState_t;

extern int		trainCount;				/* 0 if this map has no trains */
extern vec3_t	trainYard;				/* middle of the floor of the still copy; its cars point along +y */
extern float	trainPitch;				/* from one car to the next */

void	Train_Init( void );
void	Train_Entity( const spawn_t *e );
void	Train_State( int num, int time, trainState_t *t );
void	Train_Car( const trainState_t *t, int car, vec3_t origin, vec3_t axis[3] );	/* axis: right, forward, up */
void	Train_Place( const trainState_t *t, const vec3_t yardPoint, vec3_t world, float *yaw );	/* yaw to add to an angle in the yard */
void	Train_StopAt( int stop, vec3_t middle );
int		Train_Side( int stop );			/* which side the platform is on: 1 right, -1 left */

#endif
