package com.powerguard.app.data.local;

import androidx.lifecycle.LiveData;
import androidx.room.Dao;
import androidx.room.Insert;
import androidx.room.OnConflictStrategy;
import androidx.room.Query;

import java.util.List;

@Dao
public interface AlertCacheDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    void upsertAll(List<AlertCacheEntity> items);

    @Query("SELECT * FROM alert_cache ORDER BY cachedAtEpochMs DESC LIMIT 100")
    LiveData<List<AlertCacheEntity>> observeAll();

    @Query("SELECT * FROM alert_cache ORDER BY cachedAtEpochMs DESC LIMIT 100")
    List<AlertCacheEntity> getAllSync();

    @Query("DELETE FROM alert_cache")
    void clearAll();
}
