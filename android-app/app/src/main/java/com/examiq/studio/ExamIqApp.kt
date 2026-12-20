package com.examiq.studio

import android.app.Application
import com.examiq.studio.di.AppContainer

class ExamIqApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(applicationContext)
    }
}
