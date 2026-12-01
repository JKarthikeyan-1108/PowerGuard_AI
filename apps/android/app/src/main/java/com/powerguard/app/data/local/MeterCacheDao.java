package com.powerguard.app.data.local;

import androidx.lifecycle.LiveData;
import androidx.room.Dao;
import androidx.room.Insert;
import androidx.room.OnConflictStrategy;
import androidx.room.Query;

import java.util.List;

@Dao
public interface MeterCacheDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    void upsertAll(List<MeterCacheEntity> items);

    @Query("SELECT * FROM meter_cache ORDER BY cachedAtEpochMs DESC")
    LiveData<List<MeterCacheEntity>> observeAll();

    @Query("SELECT * FROM meter_cache ORDER BY cachedAtEpochMs DESC")
    List<MeterCacheEntity> getAllSync();

    @Query("DELETE FROM meter_cache")
    void clearAll();
}
