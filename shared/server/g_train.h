/* Getting on and off trains. See common/train.h for how it works. */
#ifndef G_TRAIN_H
#define G_TRAIN_H
#include "../common/train.h"

void	Ride_Init( void );
int		Ride_Think( playerState_t *ps, int time );	/* after the player has moved; returns how black the screen should be */
qboolean Ride_GateOpen( const char *name, const playerState_t *ps, int time );	/* "stop0".."stop2", "left", "right" */
void	Ride_ClearGates( playerState_t *ps, int time );	/* nobody gets shut in a door */
#endif
