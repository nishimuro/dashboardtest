from django.urls import path
from . import views

urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('api/yield/', views.yield_api, name='yield_api'),
]
