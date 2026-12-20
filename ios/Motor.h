#pragma once
#include <stdint.h>
typedef struct Motor Motor;
Motor *RFCreate(double rate);
void RFDelete(Motor *m);
void RFDrive(Motor *m, float rpm, float load);
void RFClick(Motor *m);
void RFRender(Motor *m, float *out, uint32_t frames);
