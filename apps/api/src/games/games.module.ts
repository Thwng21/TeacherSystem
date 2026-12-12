import { Module } from '@nestjs/common';
import { GamesController, StudentGamesController } from './games.controller';
import { GamesService } from './games.service';

@Module({ controllers: [GamesController, StudentGamesController], providers: [GamesService] })
export class GamesModule {}
